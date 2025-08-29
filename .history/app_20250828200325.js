const { Highrise, Events } = require("highrise.sdk.dev");
const config = require("./config");

// Inicializar bot con eventos básicos
const bot = new Highrise({
    Events: [
        Events.Messages,
        Events.Joins,
        Events.Leaves,
        Events.Tips,
        Events.DirectMessages
    ],
    Cache: true,
    AutoFetchMessages: true
});

// Evento: Bot conectado
bot.on("ready", async (session) => {
    console.log("✅ Bot conectado exitosamente");
    console.log(`👤 Bot: ${session.user.username}`);
    console.log(`🏠 Sala: ${session.room.room_name}`);
});

// Evento: Usuario se une a la sala
bot.on("playerJoin", async (user, position) => {
    console.log(`👋 ${user.username} se unió a la sala`);
    
    // Mensaje de bienvenida
    bot.whisper.send(user.id, `¡Hola ${user.username}! 👋
Bienvenido a la sala. Usa !help para ver comandos disponibles.`);
});

// Evento: Usuario sale de la sala
bot.on("playerLeave", async (user) => {
    console.log(`👋 ${user.username} salió de la sala`);
});

// Evento: Mensaje en chat
bot.on("chatCreate", async (user, message) => {
    console.log(`💬 [${user.username}]: ${message}`);
    
    // Solo procesar comandos que empiecen con !
    if (!message.startsWith("!")) return;
    
    const args = message.split(" ");
    const command = args[0].slice(1).toLowerCase();
    
    switch (command) {
        case "help":
            bot.whisper.send(user.id, `📋 **COMANDOS DISPONIBLES**
!help - Ver esta ayuda
!ping - Verificar conexión
!info - Información del bot`);
            break;
            
        case "ping":
            bot.whisper.send(user.id, "🏓 Pong! Bot funcionando correctamente");
            break;
            
        case "info":
            const uptime = Math.floor(process.uptime());
            bot.whisper.send(user.id, `🤖 **INFORMACIÓN DEL BOT**
Tiempo activo: ${uptime} segundos
Versión: 1.0.0
Estado: Operativo`);
            break;
            
        default:
            bot.whisper.send(user.id, `❌ Comando desconocido: !${command}
Usa !help para ver comandos disponibles`);
            break;
    }
});

// Evento: Tips recibidos
bot.on("playerTip", async (sender, receiver, item) => {
    console.log(`💰 ${sender.username} envió ${item.amount} oro a ${receiver.username}`);
    
    // Si el tip es para el bot
    if (receiver.id === bot.info.user.id) {
        bot.whisper.send(sender.id, `¡Gracias por el tip de ${item.amount} oro! 💰`);
    }
});

// Evento: Mensaje directo recibido
bot.on("messageCreate", async (user_id, conversation, message) => {
    console.log(`📩 Mensaje directo recibido de ${user_id}: ${message}`);
    
    // Auto-respuesta básica para mensajes directos
    await bot.direct.send(conversation.id, `¡Hola! Soy un bot básico.
Ve a la sala para interactuar conmigo usando comandos como !help`);
});

// Manejo de errores
bot.on("error", (error) => {
    console.error("❌ Error del bot:", error);
});

// Iniciar el bot
bot.login(config.token, config.room)
    .then(() => {
        console.log("🚀 Proceso de login iniciado...");
    })
    .catch(error => {
        console.error("❌ Error en login:", error);
        process.exit(1);
    });

// Manejo de errores del proceso
process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection:', reason);
});

process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
    process.exit(1);
});

console.log("🤖 Bot iniciado - Esperando conexión...");