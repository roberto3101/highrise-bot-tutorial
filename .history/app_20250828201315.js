const { Highrise, Events } = require("highrise.sdk.dev");
const config = require("./config");

// Configuración del bot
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

// Base de datos simple en memoria (se pierde al reiniciar)
const gameData = {
    userBalances: new Map(),
    userRoles: {
        owner: ['tu_username_aqui'], // Cambia esto por tu username
        admin: [],
        regular: []
    }
};

// Sistema de roles básico
function getUserRole(username) {
    const usernameLower = username.toLowerCase();
    for (const [role, users] of Object.entries(gameData.userRoles)) {
        if (users.includes(usernameLower)) {
            return role;
        }
    }
    return 'regular';
}

function hasPermission(username, permission) {
    const role = getUserRole(username);
    const permissions = {
        owner: ['all'],
        admin: ['kick', 'ban', 'announce'],
        regular: []
    };
    const userPermissions = permissions[role] || [];
    return userPermissions.includes('all') || userPermissions.includes(permission);
}

// Funciones de balance
function getUserBalance(userId) {
    return gameData.userBalances.get(userId) || 0;
}

function updateUserBalance(userId, amount) {
    const currentBalance = getUserBalance(userId);
    const newBalance = Math.max(0, currentBalance + amount);
    gameData.userBalances.set(userId, newBalance);
    return newBalance;
}

// Eventos del bot
bot.on("ready", async (session) => {
    console.log("✅ Bot conectado exitosamente");
    
    // Manejar diferentes estructuras del objeto session
    try {
        if (session && session.user && session.user.username) {
            console.log(`👤 Bot: ${session.user.username}`);
        } else if (session && session.username) {
            console.log(`👤 Bot: ${session.username}`);
        } else {
            console.log(`👤 Bot conectado (estructura de sesión diferente)`);
        }
        
        if (session && session.room && session.room.room_name) {
            console.log(`🏠 Sala: ${session.room.room_name}`);
        } else {
            console.log(`🏠 Conectado a la sala`);
        }
    } catch (error) {
        console.log("Bot conectado - Info de sesión no disponible");
    }
});

bot.on("playerJoin", async (user, position) => {
    console.log(`👋 ${user.username} se unió`);
    
    const role = getUserRole(user.username);
    const balance = getUserBalance(user.id);
    
    bot.whisper.send(user.id, `¡Hola ${user.username}!
Rol: ${role.toUpperCase()}
Balance: ${balance} oro
💰 Envía oro al bot para aumentar tu balance
❓ Usa !help para comandos`);
});

bot.on("playerLeave", async (user) => {
    console.log(`👋 ${user.username} salió`);
});

bot.on("playerTip", async (sender, receiver, item) => {
    // Solo procesar tips al bot
    if (receiver.id !== bot.info.user.id) return;
    
    const amount = item.amount;
    updateUserBalance(sender.id, amount);
    const newBalance = getUserBalance(sender.id);
    
    bot.whisper.send(sender.id, `💰 +${amount} oro añadido
💳 Balance: ${newBalance} oro`);
});

bot.on("chatCreate", async (user, message) => {
    console.log(`💬 [${user.username}]: ${message}`);
    
    // Solo comandos con !
    if (!message.startsWith("!")) return;
    
    const args = message.split(" ");
    const command = args[0].slice(1).toLowerCase();
    
    switch (command) {
        case "help":
            bot.whisper.send(user.id, `📋 **COMANDOS**
💰 !balance | !bal - Ver tu oro
💸 !cashout [cantidad] - Retirar oro
📊 !stats - Ver estadísticas
🔧 !gold - Ver oro del bot (owners)`);
            break;
            
        case "balance":
        case "bal":
            const balance = getUserBalance(user.id);
            bot.whisper.send(user.id, `💰 Balance: ${balance} oro`);
            break;
            
        case "cashout":
            if (args.length < 2) {
                bot.whisper.send(user.id, "💡 Uso: !cashout [cantidad]");
                return;
            }
            
            const withdrawAmount = parseInt(args[1]);
            const validAmounts = [10, 50, 100, 500, 1000];
            
            if (!validAmounts.includes(withdrawAmount)) {
                bot.whisper.send(user.id, "❌ Cantidades válidas: 10, 50, 100, 500, 1000");
                return;
            }
            
            const currentBalance = getUserBalance(user.id);
            if (withdrawAmount > currentBalance) {
                bot.whisper.send(user.id, `❌ Insuficiente. Tienes: ${currentBalance} oro`);
                return;
            }
            
            try {
                await bot.player.tip(user.id, withdrawAmount);
                updateUserBalance(user.id, -withdrawAmount);
                const newBalance = getUserBalance(user.id);
                
                bot.whisper.send(user.id, `💸 Retiro: ${withdrawAmount} oro
💳 Balance: ${newBalance} oro`);
                
            } catch (error) {
                bot.whisper.send(user.id, `❌ Error: ${error.message}`);
            }
            break;
            
        case "stats":
            const totalUsers = gameData.userBalances.size;
            const totalBalance = Array.from(gameData.userBalances.values()).reduce((sum, bal) => sum + bal, 0);
            
            bot.whisper.send(user.id, `📊 **ESTADÍSTICAS**
👥 Usuarios: ${totalUsers}
💰 Total oro virtual: ${totalBalance}`);
            break;
            
        case "gold":
            if (!hasPermission(user.username, 'all')) {
                bot.whisper.send(user.id, "❌ Solo owners");
                return;
            }
            
            try {
                let botRealGold = 0;
                try {
                    botRealGold = await bot.wallet.gold.get();
                } catch (e) {
                    console.log("Error obteniendo oro:", e.message);
                }
                
                bot.whisper.send(user.id, `💰 **ORO DEL BOT**
🤖 Oro real: ${botRealGold}`);
                
            } catch (error) {
                bot.whisper.send(user.id, `❌ Error: ${error.message}`);
            }
            break;
            
        case "announce":
            if (!hasPermission(user.username, 'announce')) {
                bot.whisper.send(user.id, "❌ Sin permisos");
                return;
            }
            
            if (args.length < 2) {
                bot.whisper.send(user.id, "💡 Uso: !announce [mensaje]");
                return;
            }
            
            const announcement = args.slice(1).join(" ");
            bot.message.send(`📢 ${announcement}`);
            break;
            
        default:
            bot.whisper.send(user.id, `❌ Comando desconocido: !${command}
Usa !help para ver comandos`);
            break;
    }
});

// Mensajes directos
bot.on("messageCreate", async (user_id, conversation, message) => {
    console.log(`📩 DM de ${user_id}: ${message}`);
    
    await bot.direct.send(conversation.id, `¡Hola! Soy un bot básico.
Ve a la sala para usar comandos como !help`);
});

// Manejo de errores
bot.on("error", (error) => {
    console.error("❌ Error:", error);
});

process.on('unhandledRejection', (reason) => {
    console.error('Error no manejado:', reason);
});

// Iniciar bot
bot.login(config.token, config.room)
    .then(() => {
        console.log("🚀 Iniciando bot...");
    })
    .catch(error => {
        console.error("❌ Error en login:", error);
        process.exit(1);
    });

console.log("🤖 Bot iniciado - Esperando conexión...");