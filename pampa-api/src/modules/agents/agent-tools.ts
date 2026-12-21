import type { AiToolDefinition } from '../ai/provider/ai-tool.interface';
import {
  TRADE_IN_BATTERY as TRADE_IN_BATTERY_FOR_TOOL,
  TRADE_IN_CONDITIONS as TRADE_IN_CONDITIONS_FOR_TOOL,
} from '../storefront/trade-in/trade-in-settings';
import type { AgentCatalogService } from './agent-catalog.service';
import type { AgentOrderService } from './agent-order.service';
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

/** Turns the chat into a PENDING store order, for STORE agents. */
export function buildOrderTool(orders: AgentOrderService): AgentTool {
  return {
    definition: {
      name: 'create_order',
      description:
        'Registra el pedido del cliente en la tienda (queda pendiente hasta que el equipo lo confirme). Usala SOLO después de que el cliente confirmó el resumen: productos, cantidades, total, retiro o entrega y medio de pago.',
      inputSchema: {
        type: 'object',
        properties: {
          customerName: {
            type: 'string',
            description: 'Nombre y apellido del cliente',
          },
          phone: {
            type: 'string',
            description:
              'Teléfono de contacto, solo si el cliente dio otro distinto al de este chat',
          },
          items: {
            type: 'array',
            description: 'Productos del pedido',
            items: {
              type: 'object',
              properties: {
                productId: {
                  type: 'string',
                  description: 'productId que devolvió search_catalog',
                },
                variantId: {
                  type: 'string',
                  description:
                    'variantId que devolvió search_catalog, si el producto tiene variantes',
                },
                quantity: { type: 'number', description: 'Cantidad' },
              },
              required: ['productId', 'quantity'],
            },
          },
          delivery: {
            type: 'string',
            enum: ['PICKUP', 'DELIVERY'],
            description:
              'PICKUP = retira en el local; DELIVERY = entrega a domicilio a coordinar con el equipo',
          },
          address: {
            type: 'string',
            description:
              'Dirección de entrega (calle, número, barrio, localidad). Obligatoria con DELIVERY',
          },
          deliveryWhen: {
            type: 'string',
            description:
              'Día y franja horaria que prefiere para retirar o recibir (ej: "mañana a la tarde")',
          },
          paymentMethod: {
            type: 'string',
            enum: ['MERCADOPAGO', 'TRANSFER', 'CASH', 'TO_AGREE'],
            description:
              'Medio de pago elegido, solo entre los que acepta la tienda. Si no sabe, TO_AGREE',
          },
          notes: {
            type: 'string',
            description: 'Otra aclaración del cliente, en una frase',
          },
        },
        required: ['customerName', 'items', 'delivery'],
      },
    },
    handler: (args, context) => orders.create(context, args),
  };
}

/** Plan canje quote over the owner's store settings, for STORE agents. */
export function buildTradeInTool(catalog: AgentCatalogService): AgentTool {
  return {
    definition: {
      name: 'quote_trade_in',
      description:
        'Cotiza el iPhone usado del cliente para el plan canje (lo entrega como parte de pago o lo vende). Llamala sin datos para saber qué modelos se toman; si faltan datos te dice cuáles (needs) y las opciones válidas.',
      inputSchema: {
        type: 'object',
        properties: {
          model: {
            type: 'string',
            description:
              'Modelo exacto de la lista de modelos (ej: "iPhone 13 Pro")',
          },
          capacity: { type: 'string', description: 'Capacidad (ej: "128GB")' },
          condition: {
            type: 'string',
            enum: [...TRADE_IN_CONDITIONS_FOR_TOOL],
            description: 'Estado estético',
          },
          battery: {
            type: 'string',
            enum: [...TRADE_IN_BATTERY_FOR_TOOL],
            description: 'Rango de salud de batería',
          },
          unlocked: {
            type: 'boolean',
            description: 'Liberado y sin cuenta de iCloud',
          },
          works: {
            type: 'boolean',
            description: 'Funciona todo bien (pantalla, cámaras, Face ID)',
          },
          withBox: { type: 'boolean', description: 'Entrega la caja original' },
          withCable: {
            type: 'boolean',
            description: 'Entrega el cable original',
          },
          withCharger: { type: 'boolean', description: 'Entrega cargador' },
        },
      },
    },
    handler: async (args, context) =>
      catalog.quoteTradeIn(context.ownerCompanyId, args),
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
