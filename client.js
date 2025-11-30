const WebSocket = require('ws');
const readline = require('readline');

const ws = new WebSocket("wss://hidden-tree-8ed4.arthrmrs.workers.dev");

ws.on('open', () => {
  console.log('Conexão estabelecida com sucesso!');
  console.log('Digite suas mensagens e pressione Enter para enviar.');
  console.log('Digite "sair" para encerrar.\n');
  
  // Envia mensagem inicial
  ws.send("oi");
  
  // Configura interface de leitura do console
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: '> '
  });
  
  rl.prompt();
  
  rl.on('line', (input) => {
    const mensagem = input.trim();
    
    if (mensagem.toLowerCase() === 'sair') {
      console.log('Encerrando conexão...');
      ws.close();
      rl.close();
      return;
    }
    
    if (mensagem) {
      ws.send(mensagem);
      console.log(`Enviado: ${mensagem}`);
    }
    
    rl.prompt();
  });
  
  rl.on('close', () => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.close();
    }
  });
});

ws.on('message', (data) => {
  console.log(`\nResposta do servidor: ${data}`);
  // Reexibe o prompt após receber mensagem
  process.stdout.write('> ');
});

ws.on('error', (error) => {
  console.error('Erro na conexão WebSocket:', error.message);
});

ws.on('close', () => {
  console.log('\nConexão WebSocket encerrada.');
  process.exit(0);
});