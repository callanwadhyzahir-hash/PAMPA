import type { AiToolDefinition } from '../ai/provider/ai-tool.interface';
import type { AgentCatalogService } from './agent-catalog.service';
import type { AgentsRepository, LeadFields } from './agents.repository';

/**
 * Everything an agent tool may touch: the agent's own rows, plus (STORE
 * agents) what the owner's public store already shows — never other ERP
 * data and never a user session.
 */
export interface AgentToolContext {
  agentId: string;
  conversationId: string;
  ownerCompanyId: string;
}

export interface AgentTool {
  definition: AiToolDefinition;
  handler: (
    args: Record<string, unknown>,
    context: AgentToolContext,
  ) => Promise<unknown>;
}

const LEAD_FIELD_LIMITS: Record<keyof LeadFields, number> = {
  name: 120,
  businessName: 120,
  vertical: 60,
  city: 80,
  phone: 40,
  email: 160,
  interest: 1000,
};

function leadFieldsFrom(args: Record<string, unknown>): LeadFields {
  const fields: LeadFields = {};
  for (const [key, max] of Object.entries(LEAD_FIELD_LIMITS) as [
    keyof LeadFields,
    number,
  ][]) {
    const value = args[key];
    if (typeof value === 'string' && value.trim()) {
      fields[key] = value.trim().slice(0, max);
    }
  }
  return fields;
}

/** Read-only search over the owner's public store, for STORE agents. */
export function buildCatalogTool(catalog: AgentCatalogService): AgentTool {
  return {
    definition: {
      name: 'search_catalog',
      description:
        'Busca en la tienda online productos y equipos publicados, con precio, disponibilidad y link. Usala para cualquier pregunta de productos, precios o stock.',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description:
              'Qué buscar, en pocas palabras (ej: "iphone 15 pro 256", "cargador usb-c"). Vacío lista lo destacado.',
          },
        },
      },
    },
    handler: async (args, context) =>
      catalog.search(
        context.ownerCompanyId,
        typeof args.query === 'string' ? args.query : '',
      ),
  };
}

/**
 * Agent tools write only to the agents module's own tables (agent_lead,
 * agent_conversation) — that is why they live outside AiToolRegistry, whose
 * readOnly rule protects the ERP.
 */
export function buildAgentTools(repository: AgentsRepository): AgentTool[] {
  return [
    {
      definition: {
        name: 'capture_lead',
        description:
          'Guarda o completa los datos del prospecto de esta conversación. Pasá solo los campos que conozcas.',
        inputSchema: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Nombre de la persona' },
            businessName: { type: 'string', description: 'Nombre del negocio' },
            vertical: {
              type: 'string',
              description: 'Rubro del negocio (ej: tienda Apple, ropa)',
            },
            city: { type: 'string', description: 'Ciudad o provincia' },
            phone: { type: 'string', description: 'Teléfono de contacto' },
            email: { type: 'string', description: 'Email de contacto' },
            interest: {
              type: 'string',
              description: 'Qué necesita o qué le interesó, en una frase',
            },
          },
        },
      },
      handler: async (args, context) => {
        const fields = leadFieldsFrom(args);
        if (Object.keys(fields).length === 0) {
          return { error: 'NO_FIELDS' };
        }
        await repository.upsertLead(
          context.agentId,
          context.conversationId,
          fields,
        );
        return { saved: Object.keys(fields) };
      },
    },
    {
      definition: {
        name: 'request_human',
        description:
          'Marca la conversación para que una persona del equipo la atienda.',
        inputSchema: {
          type: 'object',
          properties: {
            reason: { type: 'string', description: 'Motivo, en una frase' },
          },
        },
      },
      handler: async (_args, context) => {
        await repository.markNeedsHuman(context.conversationId);
        return { ok: true };
      },
    },
  ];
}
