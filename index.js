const bedrock = require('bedrock-protocol');

// === SERVER & AI CONFIGURATION ===
const CONFIG = {
  host: 'GreyFA.aternos.me',
  port: 58982,          // Replace with your current 5-digit Aternos Bedrock port
  username: 'AFK_Bot',  // Bot's in-game name
  version: '1.21.93',   // Matches your Aternos Bedrock 1.21.93.1 server
  offline: true,        // True when Aternos "Cracked" is ON; false for Xbox sign-in

  // OpenAI-Compatible AI Settings (Free endpoint, no sign-up required)
  aiUrl: 'https://pollinations.ai',
  aiKey: 'dummy',
  aiModel: 'openai'
};

let client;
let afkInterval;

function sendChat(message) {
  if (!client) return;
  const chunks = message.match(/.{1,200}(\s|$)/g) || [message];
  chunks.forEach((chunk, index) => {
    setTimeout(() => {
      try {
        client.queue('text', {
          type: 'chat',
          needs_translation: false,
          source_name: client.username || CONFIG.username,
          xuid: '',
          platform_chat_id: '',
          filtered_message: '',
          message: chunk.trim()
        });
      } catch (err) {
        console.log('⚠️ Chat send error:', err.message);
      }
    }, index * 600);
  });
}

async function askAI(question, sender) {
  try {
    const response = await fetch(CONFIG.aiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${CONFIG.aiKey}`
      },
      body: JSON.stringify({
        model: CONFIG.aiModel,
        messages: [
          {
            role: 'system',
            content: 'You are a helpful Minecraft Bedrock assistant inside a multiplayer server. Keep answers short, clear, and under 2 sentences so they fit nicely in Minecraft chat.'
          },
          {
            role: 'user',
            content: `${sender} asks: ${question}`
          }
        ]
      })
    });

    const data = await response.json();
    const reply = data?.choices?.[0]?.message?.content;
    return reply ? reply.replace(/\n+/g, ' ').trim() : "I couldn't think of an answer right now.";
  } catch (err) {
    console.log('⚠️ AI Error:', err.message);
    return 'AI service is temporarily unavailable.';
  }
}

function startBot() {
  console.log('Starting bedrock-afk-bot with AI...');
  console.log(`Connecting to ${CONFIG.host}:${CONFIG.port} as ${CONFIG.username}...`);

  client = bedrock.createClient({
    host: CONFIG.host,
    port: CONFIG.port,
    username: CONFIG.username,
    version: CONFIG.version,
    offline: CONFIG.offline
  });

  client.on('spawn', () => {
    console.log('✅ Bot spawned and is now online!');
    sendChat('AI Bot online! Type "bot <question>" or "!help"');

    // Anti-AFK: swing arm every 25 seconds so Aternos never kicks for inactivity
    clearInterval(afkInterval);
    afkInterval = setInterval(() => {
      try {
        client.queue('animate', {
          action_id: 1,
          runtime_entity_id: client.entityId
        });
      } catch (err) {}
    }, 25000);
  });

  // Listen for in-game chat commands & AI questions
  client.on('text', async (packet) => {
    const msg = (packet.message || '').trim();
    const sender = packet.source_name || '';

    // Ignore empty messages or messages from the bot itself
    if (!sender || sender === CONFIG.username) return;

    // 1. AI Chat Trigger: "bot <question>"
    if (msg.toLowerCase().startsWith('bot ')) {
      const question = msg.slice(4).trim();
      if (!question) return;
      console.log(`🤖 AI Question from ${sender}: ${question}`);
      const aiReply = await askAI(question, sender);
      sendChat(aiReply);
      return;
    }

    // 2. Utility Commands
    if (msg === '!help') {
      sendChat('Commands: bot <question> | !ping | !say <text> | !come');
    } else if (msg === '!ping') {
      sendChat('Pong! Bot is online and active.');
    } else if (msg.startsWith('!say ')) {
      const textToSay = msg.slice(5);
      if (textToSay) sendChat(textToSay);
    } else if (msg === '!come') {
      // Requires "op AFK_Bot" in Aternos Console
      try {
        client.queue('command_request', {
          command: `/tp @s "${sender}"`,
          origin: {
            type: 'player',
            uuid: '',
            request_id: ''
          },
          internal: false,
          version: 52
        });
        sendChat(`Teleporting to ${sender}...`);
      } catch (err) {
        console.log('⚠️ Command error:', err.message);
      }
    }
  });

  client.on('disconnect', (packet) => {
    console.log('❌ Disconnected:', packet.message || packet.reason);
  });

  client.on('error', (err) => {
    console.log('⚠️ Error:', err.message);
  });

  client.on('close', () => {
    clearInterval(afkInterval);
    console.log('🔄 Connection closed. Reconnecting in 10 seconds...');
    setTimeout(startBot, 10000);
  });
}

startBot();
