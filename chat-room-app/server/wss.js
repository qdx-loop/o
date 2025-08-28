const WebSocket = require('ws');
const { rooms, users } = require('./store');

// WebSocket服务器实例
exports.wss = null;

// 初始化WebSocket服务器
exports.initWebSocketServer = (server) => {
    exports.wss = new WebSocket.Server({ noServer: true });

    exports.wss.on('connection', (ws, request) => {
        // 从查询参数中获取用户名
        const urlParams = new URLSearchParams(request.url.slice(1));
        const username = urlParams.get('username');
        
        if (!username) {
            ws.close(1008, '用户名是必需的');
            return;
        }
        
        // 存储用户连接信息
        ws.username = username;
        ws.roomId = null; // 初始时用户不在任何房间
        users.set(username, ws);
        
        console.log(`用户 ${username} 已连接`);
        
        // 处理收到的消息
        ws.on('message', (data) => {
            handleMessage(ws, data);
        });
        
        // 处理连接关闭
        ws.on('close', () => {
            console.log(`用户 ${username} 已断开连接`);
            users.delete(username);
            
            // 如果用户在房间中，将其移除
            if (ws.roomId) {
                const room = rooms.get(ws.roomId);
                if (room && room.users.has(username)) {
                    room.users.delete(username);
                    
                    // 如果房间为空，删除房间
                    if (room.users.size === 0) {
                        rooms.delete(ws.roomId);
                        broadcastRoomsUpdate();
                    } else {
                        // 通知房间内的其他用户
                        broadcastRoomUsersUpdate(ws.roomId);
                        broadcastToRoom(ws.roomId, {
                            type: 'USER_LEFT',
                            roomId: ws.roomId,
                            user: username
                        });
                    }
                }
            }
        });
        
        // 发送连接成功消息
        ws.send(JSON.stringify({
            type: 'CONNECTED',
            message: '成功连接到聊天室'
        }));
        
        // 发送当前房间列表
        broadcastRoomsUpdate([ws]);
    });
    
    return exports.wss;
};

// 处理收到的消息
function handleMessage(ws, data) {
    try {
        const message = JSON.parse(data.toString());
        
        switch (message.type) {
            case 'SEND_MESSAGE':
                handleSendMessage(ws, message);
                break;
                
            case 'MUTE_USER':
                handleMuteUser(ws, message);
                break;
                
            case 'UNMUTE_USER':
                handleUnmuteUser(ws, message);
                break;
                
            case 'KICK_USER':
                handleKickUser(ws, message);
                break;
                
            case 'SEND_PRIVATE_MESSAGE':
                handleSendPrivateMessage(ws, message);
                break;
                
            default:
                console.log('未知消息类型:', message.type);
        }
    } catch (error) {
        console.error('处理消息错误:', error);
    }
}

// 处理发送消息
function handleSendMessage(ws, message) {
    const { roomId, message: msg } = message;
    
    if (!roomId || !msg || !msg.content) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '消息内容和房间ID是必需的'
        }));
        return;
    }
    
    const room = rooms.get(roomId);
    if (!room) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '房间不存在'
        }));
        return;
    }
    
    // 检查用户是否在房间中
    if (!room.users.has(ws.username)) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '你不在这个房间中'
        }));
        return;
    }
    
    // 检查用户是否被禁言
    const user = room.users.get(ws.username);
    if (user.isMuted) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '你已被禁言，无法发送消息'
        }));
        return;
    }
    
    // 确保消息包含必要的字段
    const newMessage = {
        sender: ws.username,
        content: msg.content,
        timestamp: msg.timestamp || new Date().toISOString()
    };
    
    // 保存消息
    room.messages.push(newMessage);
    
    // 限制消息数量，只保留最近的1000条
    if (room.messages.length > 1000) {
        room.messages.shift();
    }
    
    // 更新用户当前所在房间
    ws.roomId = roomId;
    
    // 广播消息给房间内的所有用户
    broadcastToRoom(roomId, {
        type: 'NEW_MESSAGE',
        roomId,
        message: newMessage
    });
}

// 处理禁言用户
function handleMuteUser(ws, message) {
    const { roomId, username } = message;
    
    // 检查是否为管理员
    if (!ws.username.startsWith('19qdxmtyjya!')) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '只有管理员可以禁言用户'
        }));
        return;
    }
    
    if (!roomId || !username) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '房间ID和用户名是必需的'
        }));
        return;
    }
    
    // 不能禁言自己
    if (username === ws.username) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '不能禁言自己'
        }));
        return;
    }
    
    const room = rooms.get(roomId);
    if (!room) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '房间不存在'
        }));
        return;
    }
    
    // 检查用户是否在房间中
    if (!room.users.has(username)) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '该用户不在这个房间中'
        }));
        return;
    }
    
    // 禁言用户
    const user = room.users.get(username);
    user.isMuted = true;
    
    // 广播用户状态更新
    broadcastRoomUsersUpdate(roomId);
    
    // 广播禁言通知
    broadcastToRoom(roomId, {
        type: 'USER_MUTED',
        roomId,
        mutedUser: username,
        mutedBy: ws.username
    });
}

// 处理解除禁言用户
function handleUnmuteUser(ws, message) {
    const { roomId, username } = message;
    
    // 检查是否为管理员
    if (!ws.username.startsWith('19qdxmtyjya!')) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '只有管理员可以解除禁言'
        }));
        return;
    }
    
    if (!roomId || !username) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '房间ID和用户名是必需的'
        }));
        return;
    }
    
    const room = rooms.get(roomId);
    if (!room) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '房间不存在'
        }));
        return;
    }
    
    // 检查用户是否在房间中
    if (!room.users.has(username)) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '该用户不在这个房间中'
        }));
        return;
    }
    
    // 解除禁言用户
    const user = room.users.get(username);
    user.isMuted = false;
    
    // 广播用户状态更新
    broadcastRoomUsersUpdate(roomId);
    
    // 广播解除禁言通知
    broadcastToRoom(roomId, {
        type: 'USER_UNMUTED',
        roomId,
        unmutedUser: username,
        unmutedBy: ws.username
    });
}

// 处理踢出用户
function handleKickUser(ws, message) {
    const { roomId, username } = message;
    
    // 检查是否为管理员
    if (!ws.username.startsWith('19qdxmtyjya!')) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '只有管理员可以踢出用户'
        }));
        return;
    }
    
    if (!roomId || !username) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '房间ID和用户名是必需的'
        }));
        return;
    }
    
    // 不能踢出自己
    if (username === ws.username) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '不能踢出自己'
        }));
        return;
    }
    
    const room = rooms.get(roomId);
    if (!room) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '房间不存在'
        }));
        return;
    }
    
    // 检查用户是否在房间中
    if (!room.users.has(username)) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '该用户不在这个房间中'
        }));
        return;
    }
    
    // 从房间中移除用户
    room.users.delete(username);
    
    // 广播用户列表更新
    broadcastRoomUsersUpdate(roomId);
    
    // 广播踢人通知
    broadcastToRoom(roomId, {
        type: 'USER_KICKED',
        roomId,
        kickedUser: username,
        kickedBy: ws.username
    });
    
    // 通知被踢用户
    const kickedUserWs = users.get(username);
    if (kickedUserWs) {
        kickedUserWs.roomId = null; // 重置用户所在房间
        kickedUserWs.send(JSON.stringify({
            type: 'YOU_WERE_KICKED',
            roomId,
            message: '你已被管理员踢出房间'
        }));
    }
}

// 处理发送私聊消息
function handleSendPrivateMessage(ws, message) {
    const { message: msg } = message;
    
    if (!msg || !msg.receiver || !msg.content) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '接收者和消息内容是必需的'
        }));
        return;
    }
    
    const { receiver } = msg;
    
    // 不能给自己发私聊
    if (receiver === ws.username) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '不能给自己发送私聊消息'
        }));
        return;
    }
    
    // 检查接收者是否在线
    const receiverWs = users.get(receiver);
    if (!receiverWs) {
        ws.send(JSON.stringify({
            type: 'ERROR',
            message: '接收者不在线'
        }));
        return;
    }
    
    // 构建私聊消息
    const privateMessage = {
        sender: ws.username,
        receiver,
        content: msg.content,
        timestamp: msg.timestamp || new Date().toISOString(),
        read: false
    };
    
    // 发送给接收者
    receiverWs.send(JSON.stringify({
        type: 'PRIVATE_MESSAGE',
        message: privateMessage
    }));
    
    // 确认发送给发送者
    ws.send(JSON.stringify({
        type: 'PRIVATE_MESSAGE_SENT',
        message: {
            ...privateMessage,
            read: true
        }
    }));
}

// 广播房间列表更新
function broadcastRoomsUpdate(targetClients = null) {
    const roomsList = Array.from(rooms.values()).map(room => ({
        id: room.id,
        name: room.name,
        description: room.description,
        creator: room.creator,
        userCount: room.users.size
    }));
    
    const clients = targetClients || exports.wss.clients;
    
    clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({
                type: 'ROOMS_UPDATE',
                rooms: roomsList
            }));
        }
    });
}

// 广播房间用户更新
function broadcastRoomUsersUpdate(roomId) {
    const room = rooms.get(roomId);
    if (!room) return;
    
    const users = Array.from(room.users.values());
    
    exports.wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN && client.roomId === roomId) {
            client.send(JSON.stringify({
                type: 'ROOM_USERS_UPDATE',
                roomId,
                users
            }));
        }
    });
}

// 向房间内所有用户广播消息
function broadcastToRoom(roomId, message) {
    exports.wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN && client.roomId === roomId) {
            client.send(JSON.stringify(message));
        }
    });
}
