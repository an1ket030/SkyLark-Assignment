/**
 * Gemini function declarations (tool definitions) for the BI agent.
 *
 * Each tool wraps one or more BI engine functions.
 * The LLM decides which tools to call — deterministic code does the computation.
 */

import { SchemaType } from '@google/generative-ai';
import type { Tool } from '@google/generative-ai';

export const AGENT_TOOLS: Tool[] = [
  {
    functionDeclarations: [
      {
        name: 'query_pipeline_metrics',
        description:
          'Get overall pipeline health metrics from the Deals board: total pipeline value, weighted pipeline value (by closure probability), win rate, deal counts by status, stage breakdown, and probability breakdown. Optionally filter by sector or deal status.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            sector: {
              type: SchemaType.STRING,
              description:
                'Filter to a specific sector: Mining, Powerline, Renewables, Railways, Construction, Security and Surveillance, Aviation, Manufacturing, DSP, Tender, Others',
            },
            dealStatus: {
              type: SchemaType.STRING,
              description: 'Filter by deal status: open, won, dead, on_hold',
            },
          },
        },
      },
      {
        name: 'query_deals_by_sector',
        description:
          'Break down deals and pipeline value by sector. Returns deal count, total value, won value, open value, and win rate per sector.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            sector: {
              type: SchemaType.STRING,
              description: 'Optional: filter to a single sector for detailed breakdown',
            },
          },
        },
      },
      {
        name: 'query_deals_by_time',
        description:
          'Show deals and pipeline value broken down by month and quarter (Indian fiscal year, Apr–Mar). Useful for trend analysis.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            sector: {
              type: SchemaType.STRING,
              description: 'Optional: filter to a specific sector',
            },
          },
        },
      },
      {
        name: 'query_work_order_status',
        description:
          'Get the distribution of Work Orders by execution status (Completed, Ongoing, Not Started, Paused, Partial Completed, Details Pending) with count, percentage, and total contract value per status.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            sector: {
              type: SchemaType.STRING,
              description: 'Optional: filter to a specific sector',
            },
          },
        },
      },
      {
        name: 'query_cycle_time',
        description:
          'Calculate the average, median, min, and max project cycle time in days (from Probable Start Date to Data Delivery Date) across Work Orders.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            sector: {
              type: SchemaType.STRING,
              description: 'Optional: filter to a specific sector',
            },
          },
        },
      },
      {
        name: 'query_billing_health',
        description:
          'Get billing and collection health from Work Orders: invoice status distribution, total contract value, billed value, collected amount, amount receivable, billing completion rate, and collection rate.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            sector: {
              type: SchemaType.STRING,
              description: 'Optional: filter to a specific sector',
            },
          },
        },
      },
      {
        name: 'query_overdue_work_orders',
        description:
          'Find Work Orders where the Probable End Date has passed but the project is not yet Completed. Returns list sorted by days overdue.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {},
        },
      },
      {
        name: 'query_cross_board',
        description:
          'Cross-board analysis: how many Won deals have a corresponding Work Order? What is the deals-to-work-order conversion rate? Also provides sector comparison across both boards.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {},
        },
      },
      {
        name: 'generate_leadership_update',
        description:
          'Generate a structured executive leadership update covering: headline pipeline metrics, sector performance, work order status summary, billing health, key risks and data gaps. Returns formatted markdown suitable for copy-pasting into leadership communications.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            includeDetails: {
              type: SchemaType.BOOLEAN,
              description: 'If true, include detailed breakdowns. If false (default), show summary only.',
            },
          },
        },
      },
      {
        name: 'ask_clarification',
        description:
          'Use this when a user query is genuinely ambiguous and you need more information to give an accurate answer. Returns a clarifying question to show the user.',
        parameters: {
          type: SchemaType.OBJECT,
          properties: {
            question: {
              type: SchemaType.STRING,
              description: 'The specific clarifying question to ask the user',
            },
            context: {
              type: SchemaType.STRING,
              description: 'Brief explanation of why clarification is needed',
            },
          },
          required: ['question'],
        },
      },
    ],
  },
];
