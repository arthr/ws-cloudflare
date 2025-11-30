/**
 * Worker - Ponto de entrada para requisições WebSocket
 * 
 * O Worker valida requisições e faz proxy para o Durable Object.
 * Isso evita cobranças no Durable Object por requisições inválidas.
 * 
 * Referência: https://developers.cloudflare.com/durable-objects/best-practices/websockets/
 */

// Importa e exporta o Durable Object
export { WebSocketHibernationServer } from './websocket-server.js';

export default {
  async fetch(request, env, ctx) {
    // Valida se é uma requisição WebSocket
    const upgradeHeader = request.headers.get("Upgrade");
    if (!upgradeHeader || upgradeHeader !== "websocket") {
      return new Response("Esperado header Upgrade: websocket", {
        status: 426,
        statusText: "Upgrade Required",
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
        },
      });
    }

    // Validação de Origin para segurança
    const origin = request.headers.get("Origin");
    const url = new URL(request.url);
    
    // Lista de origins permitidas
    const allowedOrigins = [
      "https://jogo.work",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://localhost",
      "http://127.0.0.1",
      "http://localhost:5175"
    ];

    // Em desenvolvimento (wrangler dev), permitir origens locais
    const isDev = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    
    if (origin && !isDev) {
      const isAllowed = allowedOrigins.some(allowed => origin.startsWith(allowed));
      if (!isAllowed) {
        return new Response("Origin não autorizada", {
          status: 403,
          statusText: "Forbidden",
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
          },
        });
      }
    }

    // Obtém instância do Durable Object
    // Usando "global-chat" para sala de chat global
    // Todas as conexões vão para a mesma instância
    const durableObjectId = env.WEBSOCKET_HIBERNATION_SERVER.idFromName("global-chat");
    const durableObjectStub = env.WEBSOCKET_HIBERNATION_SERVER.get(durableObjectId);

    // Faz proxy da requisição para o Durable Object
    // O DO aceitará a conexão e retornará o lado cliente
    return durableObjectStub.fetch(request);
  },
};
  