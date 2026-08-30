/**
 * Agent orchestrator: drives Gemini multi-turn conversation with tool use.
 *
 * Flow:
 * 1. Send user message + history to Gemini with tool definitions
 * 2. Gemini responds with functionCall → execute the BI tool
 * 3. Send functionResponse back → Gemini produces final text answer
 * 4. Collect all quality reports and tool names used
 */

import {
  GoogleGenerativeAI,
  type Content,
  type Part,
} from '@google/generative-ai';
import { SYSTEM_PROMPT } from './system-prompt';
import { AGENT_TOOLS } from './tools';
import type { ChatMessage, AgentResponse } from './types';
import type { DataQualityReport } from '../normalization/types';

// Import BI functions
import {
  getPipelineMetrics,
  getDealsBySector,
  getDealsByTimePeriod,
} from '../bi/pipeline';
import {
  getWorkOrderStatusDistribution,
  getAverageCycleTime,
  getBillingHealth,
  getOverdueWorkOrders,
} from '../bi/operations';
import {
  getDealsToWorkOrdersConversion,
  getCrossBoardSectorComparison,
} from '../bi/crossboard';

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not set.');
  }
  return new GoogleGenerativeAI(apiKey);
}

/**
 * Execute a named BI tool with the given arguments.
 * Returns the result as a JSON-serializable object.
 */
async function executeTool(
  name: string,
  args: Record<string, unknown>
): Promise<{ result: unknown; qualityReport?: DataQualityReport }> {
  const sector = args.sector as string | undefined;

  switch (name) {
    case 'query_pipeline_metrics': {
      const result = await getPipelineMetrics({ sector, dealStatus: args.dealStatus as string | undefined });
      return { result, qualityReport: result.qualityReport };
    }
    case 'query_deals_by_sector': {
      const result = await getDealsBySector({ sector });
      return { result, qualityReport: result.qualityReport };
    }
    case 'query_deals_by_time': {
      const result = await getDealsByTimePeriod({ sector });
      return { result, qualityReport: result.qualityReport };
    }
    case 'query_work_order_status': {
      const result = await getWorkOrderStatusDistribution({ sector });
      return { result, qualityReport: result.qualityReport };
    }
    case 'query_cycle_time': {
      const result = await getAverageCycleTime({ sector });
      return { result, qualityReport: result.qualityReport };
    }
    case 'query_billing_health': {
      const result = await getBillingHealth({ sector });
      return { result, qualityReport: result.qualityReport };
    }
    case 'query_overdue_work_orders': {
      const result = await getOverdueWorkOrders();
      return { result, qualityReport: result.qualityReport };
    }
    case 'query_cross_board': {
      const [conversion, sectorComp] = await Promise.all([
        getDealsToWorkOrdersConversion(),
        getCrossBoardSectorComparison(),
      ]);
      return {
        result: { conversion, sectorComparison: sectorComp.sectors },
        qualityReport: conversion.qualityReport,
      };
    }
    case 'generate_leadership_update': {
      // Fetch all data for the leadership update
      const [pipeline, sectorBreakdown, woStatus, billingHealth, overdueWOs, crossBoard] =
        await Promise.all([
          getPipelineMetrics(),
          getDealsBySector(),
          getWorkOrderStatusDistribution(),
          getBillingHealth(),
          getOverdueWorkOrders(),
          getCrossBoardSectorComparison(),
        ]);

      const result = {
        pipelineMetrics: pipeline,
        sectorBreakdown: sectorBreakdown.sectors,
        workOrderStatus: woStatus,
        billingHealth,
        overdueWorkOrders: overdueWOs,
        sectorComparison: crossBoard.sectors,
        generatedAt: new Date().toISOString(),
      };

      return { result, qualityReport: pipeline.qualityReport };
    }
    case 'ask_clarification': {
      return {
        result: {
          clarificationNeeded: true,
          question: args.question,
          context: args.context,
        },
      };
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

/**
 * Convert ChatMessage history to Gemini Content format.
 */
function messagesToGeminiHistory(messages: ChatMessage[]): Content[] {
  return messages.map((msg) => ({
    role: msg.role === 'user' ? 'user' : 'model',
    parts: [{ text: msg.content }] as Part[],
  }));
}

/**
 * Main agent turn: process one user message and return the agent's response.
 * Handles multi-step tool-use loops internally.
 */
export async function runAgentTurn(
  history: ChatMessage[],
  userMessage: string
): Promise<AgentResponse> {
  const genAI = getGeminiClient();
  const MODEL_POOL = ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.6-flash'];
  let currentModelIndex = 0;

  function getActiveModel(modelName: string) {
    return genAI.getGenerativeModel({
      model: modelName,
      systemInstruction: SYSTEM_PROMPT,
      tools: AGENT_TOOLS,
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 4096,
      },
    });
  }

  let activeModel = getActiveModel(MODEL_POOL[currentModelIndex]);

  const contents: Content[] = [
    ...messagesToGeminiHistory(history),
    { role: 'user', parts: [{ text: userMessage }] as Part[] },
  ];

  const collectedQualityReports: DataQualityReport[] = [];
  const toolsUsed: string[] = [];

  const MAX_TOOL_ROUNDS = 5;
  let toolRound = 0;
  let candidate: any = null;

  // Helper to execute generateContent with automatic model failover and exponential retry
  async function callModelWithRetry(payload: { contents: Content[] }): Promise<any> {
    for (let mIdx = currentModelIndex; mIdx < MODEL_POOL.length; mIdx++) {
      const modelCandidate = getActiveModel(MODEL_POOL[mIdx]);
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const result = await modelCandidate.generateContent(payload);
          currentModelIndex = mIdx;
          activeModel = modelCandidate;
          return result;
        } catch (err: any) {
          const isRateLimit =
            err?.status === 429 ||
            err?.message?.includes('429') ||
            err?.message?.includes('Quota exceeded') ||
            err?.message?.includes('RESOURCE_EXHAUSTED');

          if (isRateLimit) {
            // Try next model in pool if available
            if (mIdx + 1 < MODEL_POOL.length) {
              console.warn(`[Agent] Quota limit on ${MODEL_POOL[mIdx]}, failing over to ${MODEL_POOL[mIdx + 1]}...`);
              break; // break inner attempt loop to move to next model in pool
            }
            if (attempt < 2) {
              await new Promise((resolve) => setTimeout(resolve, 2500));
              continue;
            }
          }
          if (mIdx === MODEL_POOL.length - 1) {
            throw err;
          }
        }
      }
    }
  }

  while (toolRound < MAX_TOOL_ROUNDS) {
    const res = await callModelWithRetry({ contents });
    candidate = res.response.candidates?.[0];

    const functionCalls = candidate?.content?.parts?.filter(
      (p: any) => p.functionCall
    );

    if (!functionCalls || functionCalls.length === 0) {
      break; // No more tool calls — model has a final answer
    }

    toolRound++;

    // Add model's tool request to contents
    contents.push({
      role: 'model',
      parts: candidate.content.parts,
    });

    // Execute all function calls in parallel
    const toolParts: Part[] = await Promise.all(
      functionCalls.map(async (part: any) => {
        const { name, args } = part.functionCall!;
        toolsUsed.push(name);

        try {
          const { result, qualityReport } = await executeTool(
            name,
            (args as Record<string, unknown>) ?? {}
          );
          if (qualityReport) collectedQualityReports.push(qualityReport);

          return {
            functionResponse: {
              name,
              response: { result },
            },
          } as Part;
        } catch (toolError) {
          return {
            functionResponse: {
              name,
              response: {
                error: `Tool execution failed: ${(toolError as Error).message}`,
              },
            },
          } as Part;
        }
      })
    );

    // Add function responses back to contents
    contents.push({
      role: 'user',
      parts: toolParts,
    });
  }

  // Extract final text response
  const textParts = candidate?.content?.parts?.filter((p: any) => p.text) ?? [];
  const finalText =
    textParts.map((p: any) => p.text).join('') ||
    "I wasn't able to generate a response. Please try rephrasing your question.";

  return {
    content: finalText,
    qualityReports: collectedQualityReports,
    toolsUsed,
  };
}
