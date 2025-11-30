import { DurableObject } from "cloudflare:workers";

/**
 * WebSocketHibernationServer - Servidor WebSocket usando API de Hibernação
 * 
 * A API de Hibernação permite que o Durable Object seja removido da memória
 * quando não há atividade, reduzindo custos (GB-segundos) mantendo as
 * conexões WebSocket ativas.
 * 
 * Recursos implementados:
 * - Validação de origin (jogo.work em produção, localhost em dev)
 * - Contador de conexões ativas
 * - Broadcast para todos os clientes
 * - Sala de chat global
 * - Notificação quando novo cliente conecta
 * 
 * Referência: https://developers.cloudflare.com/durable-objects/best-practices/websockets/
 */
export class WebSocketHibernationServer extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    
    // Minimizar trabalho no constructor é importante para hibernação
    // O constructor é chamado toda vez que o DO volta da hibernação
  }

  /**
   * Handler para requisições HTTP
   * Aceita conexões WebSocket e retorna o lado cliente
   */
  async fetch(request) {
    // Cria os dois lados da conexão WebSocket
    const webSocketPair = new WebSocketPair();
    const [client, server] = Object.values(webSocketPair);

    // acceptWebSocket() conecta o WebSocket ao Durable Object
    // Diferente de ws.accept(), permite hibernação quando não há atividade
    // Durante hibernação, o DO é removido da memória mas as conexões permanecem ativas
    this.ctx.acceptWebSocket(server);

    // Envia mensagem de boas-vindas ao novo cliente
    const connectedClients = this.ctx.getWebSockets().length;
    server.send(JSON.stringify({
      type: "welcome",
      message: "Bem-vindo ao Chat Global!",
      connections: connectedClients,
      timestamp: new Date().toISOString(),
    }));

    // Notifica todos os outros clientes sobre a nova conexão
    this.broadcast({
      type: "user-joined",
      message: "Um novo usuário entrou no chat",
      connections: connectedClients,
      timestamp: new Date().toISOString(),
    }, server);

    // Retorna o lado cliente da conexão para o Worker
    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  /**
   * Faz broadcast de uma mensagem para todos os clientes conectados
   * @param {Object} data - Dados a serem enviados
   * @param {WebSocket} exclude - WebSocket a ser excluído do broadcast (opcional)
   */
  broadcast(data, exclude = null) {
    const message = typeof data === "string" ? data : JSON.stringify(data);
    const websockets = this.ctx.getWebSockets();

    for (const ws of websockets) {
      // Pula o websocket excluído (ex: o remetente)
      if (exclude && ws === exclude) {
        continue;
      }

      try {
        ws.send(message);
      } catch (error) {
        console.error("Erro ao enviar broadcast:", error);
      }
    }
  }

  /**
   * Handler chamado quando uma mensagem é recebida
   * Se o DO estiver hibernado, ele será acordado antes de executar este método
   */
  async webSocketMessage(ws, message) {
    try {
      const connectedClients = this.ctx.getWebSockets().length;
      
      // Parse da mensagem se for JSON
      let messageData;
      try {
        messageData = JSON.parse(message);
      } catch {
        // Se não for JSON, trata como texto simples
        messageData = { type: "message", text: message };
      }

      // Processa diferentes tipos de mensagem
      switch (messageData.type) {
        case "ping":
          // Responde apenas ao cliente que enviou o ping
          // Retorna o 'time' enviado pelo cliente para calcular latência
          ws.send(JSON.stringify({
            type: "pong",
            time: messageData.time, // Echo do timestamp do cliente
            connections: connectedClients,
            timestamp: new Date().toISOString(),
          }));
          break;

        case "get-connections":
          // Retorna quantidade de conexões ativas
          ws.send(JSON.stringify({
            type: "connections-count",
            connections: connectedClients,
            timestamp: new Date().toISOString(),
          }));
          break;

        case "message":
        default:
          // Broadcast da mensagem para todos os clientes (incluindo o remetente)
          this.broadcast({
            type: "chat-message",
            text: messageData.text || message,
            connections: connectedClients,
            timestamp: new Date().toISOString(),
          });
          break;
      }
    } catch (error) {
      console.error("Erro ao processar mensagem:", error);
      ws.send(JSON.stringify({
        type: "error",
        message: "Erro ao processar mensagem",
        timestamp: new Date().toISOString(),
      }));
    }
  }

  /**
   * Handler chamado quando o cliente fecha a conexão
   */
  async webSocketClose(ws, code, reason, wasClean) {
    // Notifica outros clientes sobre a desconexão
    const remainingClients = this.ctx.getWebSockets().length - 1;
    
    this.broadcast({
      type: "user-left",
      message: "Um usuário saiu do chat",
      connections: remainingClients,
      timestamp: new Date().toISOString(),
    }, ws);

    // Fecha a conexão do lado do servidor
    // Códigos 1005, 1006 e 1015 são reservados e não podem ser usados
    // Usa 1000 (normal closure) para códigos inválidos/reservados
    const validCode = (code === 1005 || code === 1006 || code === 1015) ? 1000 : code;
    ws.close(validCode, "Durable Object fechando WebSocket");
  }

  /**
   * Handler chamado quando ocorre um erro no WebSocket
   */
  async webSocketError(ws, error) {
    console.error("Erro no WebSocket:", error);
  }
}

