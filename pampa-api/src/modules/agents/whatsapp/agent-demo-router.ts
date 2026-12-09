import { Injectable } from '@nestjs/common';

import { AgentsRepository } from '../agents.repository';

/** Typed by the visitor to leave the store demo and talk to the host agent again. */
const EXIT_PATTERN =
  /^\s*(salir|salir de la demo|volver|menu|menú)\s*[.!]*\s*$/i;

export const DEMO_STORE_NOTE = `Esta conversación es una demostración de PAMPA por WhatsApp: atendés como el asistente real de esta tienda (equipos, precios, plan canje, horarios, derivación a un vendedor). Si la persona pregunta por PAMPA, por el sistema o quiere terminar la demo, decile que escriba SALIR para volver con el asistente de PAMPA.`;

export function demoHostNote(storeName: string) {
  return `Demo disponible: si la persona quiere ver cómo atiende el asistente a los clientes de una tienda Apple, ofrecele que escriba "Hola ${storeName}" para hablar con el asistente de la tienda de ejemplo ${storeName}, y SALIR para volver con vos.`;
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface DemoRoute {
  agentId: string;
  /** true = the demo store's agent answers; false = the number's own agent. */
  demo: boolean;
  note?: string;
  /** The demo store's name, when demo is true. */
  storeName?: string;
}

/**
 * One WhatsApp number, two bots: the number's own agent (PAMPA's sales bot)
 * lends it to the store agent of its demo company. A message naming the demo
 * store ("Hola Nova iCenter…", what the store's WhatsApp bubble sends) moves
 * the contact into the demo; SALIR moves it back; otherwise the contact stays
 * with whichever of the two it talked to last. Demo conversations belong to
 * the store agent, so they show in the demo company's inbox.
 */
@Injectable()
export class AgentDemoRouter {
  constructor(private readonly repository: AgentsRepository) {}

  async route(
    host: { id: string; demo_company_id: string | null },
    contactKey: string,
    text: string,
  ): Promise<DemoRoute> {
    const demo = await this.repository.findDemoAgent(host);
    if (!demo) return { agentId: host.id, demo: false };
    const storeName = demo.names[0];
    const stay: DemoRoute = {
      agentId: host.id,
      demo: false,
      note: demoHostNote(storeName),
    };
    const enter: DemoRoute = {
      agentId: demo.id,
      demo: true,
      note: DEMO_STORE_NOTE,
      storeName,
    };

    if (EXIT_PATTERN.test(text)) return stay;
    const normalized = ` ${normalize(text)} `;
    if (
      demo.names.some((name) => {
        const key = normalize(name);
        return key.length >= 4 && normalized.includes(` ${key} `);
      })
    ) {
      return enter;
    }
    const [inDemo, withHost] = await Promise.all([
      this.repository.findContactConversation(demo.id, contactKey),
      this.repository.findContactConversation(host.id, contactKey),
    ]);
    if (
      inDemo &&
      (!withHost || inDemo.last_message_at > withHost.last_message_at)
    ) {
      return enter;
    }
    return stay;
  }
}
