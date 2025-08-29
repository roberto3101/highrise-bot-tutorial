const { Highrise, Events } = require("highrise.sdk.dev");
const config = require("./config");

// ==================== CONFIGURACIÓN BÁSICA ====================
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

// ==================== SISTEMA DE GESTIÓN BÁSICO ====================
class BasicManager {
    constructor() {
        this.playerData = new Map();
        this.userBalances = new Map();
        this.cooldowns = new Map();
        this.roomStats = {
            totalVisitors: 0,
            currentPlayers: 0,
            startTime: new Date()
        };
        this.userRoles = {
            owner: ['roberto3101'], // Cambia por tu username
            admin: [],
            regular: []
        };
    }

    getUserRole(username) {
        const usernameLower = username.toLowerCase();
        for (const [role, users] of Object.entries(this.userRoles)) {
            if (users.includes(usernameLower)) {
                return role;
            }
        }
        return 'regular';
    }

    hasPermission(username, permission) {
        const role = this.getUserRole(username);
        const permissions = {
            owner: ['all'],
            admin: ['kick', 'ban', 'announce'],
            regular: []
        };

        const userPermissions = permissions[role] || [];
        return userPermissions.includes('all') || userPermissions.includes(permission);
    }

    setCooldown(userId, command, duration = 5000) {
        if (!this.cooldowns.has(userId)) this.cooldowns.set(userId, new Map());
        this.cooldowns.get(userId).set(command, Date.now() + duration);
    }

    hasCooldown(userId, command) {
        if (!this.cooldowns.has(userId)) return false;
        const userCooldowns = this.cooldowns.get(userId);
        if (!userCooldowns.has(command)) return false;
        return Date.now() < userCooldowns.get(command);
    }

    getUserBalance(userId) {
        return this.userBalances.get(userId) || 0;
    }

    updateUserBalance(userId, amount) {
        const currentBalance = this.getUserBalance(userId);
        const newBalance = Math.max(0, currentBalance + amount);
        this.userBalances.set(userId, newBalance);
        return newBalance;
    }
}

// ==================== INICIALIZACIÓN ====================
const manager = new BasicManager();

// ==================== EVENTOS DEL BOT ====================
bot.on("ready", async (session) => {
    console.log("Bot básico iniciado");
    manager.roomStats.startTime = new Date();

    try {
        if (session && session.user && session.user.username) {
            console.log(`Bot: ${session.user.username}`);
        } else if (session && session.username) {
            console.log(`Bot: ${session.username}`);
        } else {
            console.log(`Bot conectado`);
        }
        
        if (session && session.room && session.room.room_name) {
            console.log(`Sala: ${session.room.room_name}`);
        } else {
            console.log(`Conectado a la sala`);
        }
    } catch (error) {
        console.log("Bot conectado - Info de sesión no disponible");
    }
});

bot.on("playerJoin", async (user, position) => {
    const { id, username } = user;
    manager.playerData.set(id, { username, joinTime: Date.now() });
    manager.roomStats.totalVisitors++;
    manager.roomStats.currentPlayers++;

    const role = manager.getUserRole(username);
    const balance = manager.getUserBalance(id);
    
    const welcomeMsg = `Bienvenido ${username}!
Rol: ${role.toUpperCase()} | Balance: ${balance} oro
Envía oro al bot para aumentar tu balance
Usa !help para comandos`;

    bot.whisper.send(id, welcomeMsg);
});

bot.on("playerLeave", async (user) => {
    const { id } = user;
    manager.playerData.delete(id);
    manager.roomStats.currentPlayers--;
});

bot.on("playerTip", async (sender, receiver, item) => {
    // Solo procesar tips que van al bot
    if (receiver.id !== bot.info.user.id) {
        return;
    }

    const amount = item.amount;
    const newBalance = manager.updateUserBalance(sender.id, amount);

    bot.whisper.send(sender.id, `+${amount} oro añadido
Balance total: ${newBalance} oro`);
});

// ==================== SISTEMA DE COMANDOS ====================
bot.on("chatCreate", async (user, message) => {
    console.log(`[${user.username}]: ${message}`);
    const args = message.split(" ");

    // Anti-spam
    if (manager.hasCooldown(user.id, 'general')) return;

    // Comandos con prefijo !
    if (!message.toLowerCase().startsWith("!")) return;

    const command = message.toLowerCase().slice(1);
    const commandName = command.split(" ")[0];

    manager.setCooldown(user.id, 'general', 1000);

    switch (commandName) {
        case "help":
            bot.whisper.send(user.id, `COMANDOS BÁSICOS
!bal - Ver balance
!cashout [oro] - Retirar oro
!stats - Estadísticas
!announce [mensaje] - Anuncio (admins)`);
            break;

        case "bal":
        case "balance":
            const balance = manager.getUserBalance(user.id);
            bot.whisper.send(user.id, `Balance: ${balance} oro`);
            break;

        case "cashout":
            if (args.length < 2) {
                const balance = manager.getUserBalance(user.id);
                bot.whisper.send(user.id, `Balance: ${balance} oro
Uso: !cashout [cantidad]`);
                return;
            }

            const withdrawAmount = parseInt(args[1]);
            const validAmounts = [10, 50, 100, 500, 1000];

            if (!validAmounts.includes(withdrawAmount)) {
                bot.whisper.send(user.id, "Cantidad inválida. Válidas: 10, 50, 100, 500, 1000");
                return;
            }

            const currentBalance = manager.getUserBalance(user.id);
            if (withdrawAmount > currentBalance) {
                bot.whisper.send(user.id, `Insuficiente. Balance: ${currentBalance}`);
                return;
            }

            try {
                await bot.player.tip(user.id, withdrawAmount);
                manager.updateUserBalance(user.id, -withdrawAmount);
                const newBalance = manager.getUserBalance(user.id);

                bot.whisper.send(user.id, `Retiro: ${withdrawAmount} oro
Balance: ${newBalance} oro`);

            } catch (error) {
                bot.whisper.send(user.id, `Error: ${error.message}`);
            }
            break;

        case "stats":
            const totalUsers = manager.userBalances.size;
            const totalBalance = Array.from(manager.userBalances.values()).reduce((sum, bal) => sum + bal, 0);
            const uptime = Math.floor((Date.now() - manager.roomStats.startTime) / 60000);

            bot.whisper.send(user.id, `ESTADÍSTICAS
Usuarios: ${totalUsers}
Balance total: ${totalBalance} oro
Visitantes: ${manager.roomStats.totalVisitors}
Tiempo activo: ${uptime} min`);
            break;

        case "announce":
            if (!manager.hasPermission(user.username, 'announce')) {
                bot.whisper.send(user.id, "Sin permisos");
                return;
            }

            if (args.length < 2) {
                bot.whisper.send(user.id, "Uso: !announce [mensaje]");
                return;
            }

            const announcement = args.slice(1).join(" ");
            bot.message.send(`ANUNCIO: ${announcement}`);
            break;

        default:
            bot.whisper.send(user.id, `Comando desconocido: ${commandName}
Usa !help para ver comandos`);
            break;
    }
});

// ==================== MENSAJES DIRECTOS ====================
bot.on("messageCreate", async (user_id, conversation, message) => {
    await bot.direct.send(conversation.id, `Hola! Soy un bot básico.
Ve a la sala para usar comandos como !help`);
});

// ==================== MANEJO DE ERRORES ====================
bot.on("error", (error) => {
    console.error("Bot Error:", error);
});

process.on('unhandledRejection', (reason) => {
    console.error('Error no manejado:', reason);
});

// ==================== INICIALIZACIÓN FINAL ====================
bot.login(config.token, config.room)
    .then(() => {
        console.log("Iniciando bot básico...");
    })
    .catch(error => {
        console.error("Error en login:", error);
        process.exit(1);
    });

console.log("Bot básico iniciado - Esperando conexión...");