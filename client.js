import WebSocket from 'ws';
import readline from 'readline';

// Detecta ambiente de desenvolvimento
const isLocal = process.argv.includes('--local') || process.env.NODE_ENV === 'development';

const REMOTE_URL = "wss://hidden-tree-8ed4.arthrmrs.workers.dev";
const LOCAL_URL = "ws://localhost:3000";

const url = isLocal ? LOCAL_URL : REMOTE_URL;

console.log('╔══════════════════════════════════════════════════════════╗');
console.log('║          CHAT GLOBAL - CLIENTE WEBSOCKET                 ║');
console.log('╚══════════════════════════════════════════════════════════╝');
console.log(`\nConectando em: ${url}`);
console.log(`Ambiente: ${isLocal ? 'LOCAL (desenvolvimento)' : 'REMOTO (produção)'}\n`);

const ws = new WebSocket(url);

ws.on('open', () => {
  console.log('✓ Conexão estabelecida com sucesso!\n');
  console.log('Comandos disponíveis:');
  console.log('  - Digite mensagens normalmente para enviar ao chat');
  console.log('  - /ping       - Verifica latência');
  console.log('  - /count      - Mostra quantidade de conexões');
  console.log('  - /sair       - Encerra conexão\n');
  
  // Configura interface de leitura do console
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: '> '
  });
  
  rl.prompt();
  
  rl.on('line', (input) => {
    const mensagem = input.trim();
    
    if (!mensagem) {
      rl.prompt();
      return;
    }
    
    // Comandos especiais
    if (mensagem.toLowerCase() === '/sair') {
      console.log('\n⊗ Encerrando conexão...');
      ws.close();
      rl.close();
      return;
    }
    
    if (mensagem.toLowerCase() === '/ping') {
      const pingTime = Date.now();
      ws.send(JSON.stringify({ type: 'ping', time: pingTime }));
      return;
    }
    
    if (mensagem.toLowerCase() === '/count') {
      ws.send(JSON.stringify({ type: 'get-connections' }));
      return;
    }
    
    // Envia mensagem normal ao chat
    ws.send(JSON.stringify({
      type: 'message',
      text: mensagem,
    }));
    
    rl.prompt();
  });
  
  rl.on('close', () => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.close();
    }
  });
});

ws.on('message', (data) => {
  try {
    const message = JSON.parse(data.toString());
    
    // Limpa a linha do prompt antes de exibir a mensagem
    process.stdout.clearLine();
    process.stdout.cursorTo(0);
    
    switch (message.type) {
      case 'welcome':
        console.log(`\n┌─────────────────────────────────────────────────────────┐`);
        console.log(`│ ${message.message.padEnd(55)} │`);
        console.log(`│ Conexões ativas: ${String(message.connections).padEnd(39)} │`);
        console.log(`└─────────────────────────────────────────────────────────┘\n`);
        break;
        
      case 'user-joined':
        console.log(`\n[🟢 ENTROU] ${message.message} (Total: ${message.connections})`);
        break;
        
      case 'user-left':
        console.log(`\n[🔴 SAIU] ${message.message} (Total: ${message.connections})`);
        break;
        
      case 'chat-message':
        const time = new Date(message.timestamp).toLocaleTimeString('pt-BR');
        console.log(`\n[${time}] ${message.text}`);
        break;
        
      case 'pong':
        const latency = message.time ? Date.now() - message.time : 'N/A';
        console.log(`\n[📡 PING] Latência: ${latency}ms | Conexões: ${message.connections}`);
        break;
        
      case 'connections-count':
        console.log(`\n[👥 CONEXÕES] Total de usuários online: ${message.connections}`);
        break;
        
      case 'error':
        console.log(`\n[❌ ERRO] ${message.message}`);
        break;
        
      default:
        console.log(`\n[SERVIDOR] ${JSON.stringify(message)}`);
    }
    
    // Reexibe o prompt após receber mensagem
    process.stdout.write('> ');
  } catch (error) {
    // Se não for JSON, exibe como texto simples
    console.log(`\n[SERVIDOR] ${data}`);
    process.stdout.write('> ');
  }
});

ws.on('error', (error) => {
  console.error('\n[❌ ERRO] Erro na conexão WebSocket:', error.message);
});

ws.on('close', () => {
  console.log('\n⊗ Conexão WebSocket encerrada.');
  process.exit(0);
});