import { rooms } from '../../../server/store';

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ message: '方法不允许' });
    }

    const { roomId } = req.query;
    const { username } = req.body;

    if (!roomId || !username) {
        return res.status(400).json({ message: '房间ID和用户名都是必需的' });
    }

    const room = rooms.get(roomId);
    if (!room) {
        return res.status(404).json({ message: '房间不存在' });
    }

    // 检查用户是否已在房间中
    if (room.users.has(username)) {
        // 返回房间信息，但不重复加入
        return res.status(200).json({
            room: {
                id: room.id,
                name: room.name,
                description: room.description
            },
            users: Array.from(room.users.values()),
            messages: room.messages
        });
    }

    // 添加用户到房间
    room.users.set(username, {
        username,
        isMuted: false
    });

    // 通知房间内的所有用户有新用户加入
    broadcastRoomUsersUpdate(roomId);
    
    // 广播用户加入通知
    broadcastToRoom(roomId, {
        type: 'USER_JOINED',
        roomId,
        user: username
    });

    res.status(200).json({
        room: {
            id: room.id,
            name: room.name,
            description: room.description
        },
        users: Array.from(room.users.values()),
        messages: room.messages
    });
}

// 广播房间用户更新
function broadcastRoomUsersUpdate(roomId) {
    const room = rooms.get(roomId);
    if (!room) return;
    
    const { wss } = require('../../../server/wss');
    if (!wss) return;
    
    const users = Array.from(room.users.values());
    
    wss.clients.forEach(client => {
        // 只发送给在这个房间中的用户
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
    const { wss } = require('../../../server/wss');
    if (!wss) return;
    
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN && client.roomId === roomId) {
            client.send(JSON.stringify(message));
        }
    });
}
