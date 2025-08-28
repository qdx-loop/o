import { rooms, generateId } from '../../server/store';

export default async function handler(req, res) {
    if (req.method === 'GET') {
        // 获取所有房间
        const roomsList = Array.from(rooms.values()).map(room => ({
            id: room.id,
            name: room.name,
            description: room.description,
            creator: room.creator,
            userCount: room.users.size
        }));
        
        return res.status(200).json({ rooms: roomsList });
    } 
    else if (req.method === 'POST') {
        // 创建新房间
        const { name, description, creator } = req.body;
        
        if (!name || typeof name !== 'string' || name.trim() === '') {
            return res.status(400).json({ message: '请输入有效的房间名称' });
        }
        
        if (!creator || typeof creator !== 'string' || creator.trim() === '') {
            return res.status(400).json({ message: '无效的创建者信息' });
        }
        
        const roomId = generateId();
        const newRoom = {
            id: roomId,
            name: name.trim(),
            description: description ? description.trim() : '',
            creator,
            users: new Map(), // username -> { username, isMuted }
            messages: []
        };
        
        rooms.set(roomId, newRoom);
        
        // 自动加入创建者
        newRoom.users.set(creator, {
            username: creator,
            isMuted: false
        });
        
        // 通知所有连接的客户端房间列表已更新
        broadcastRoomsUpdate();
        
        return res.status(201).json({
            success: true,
            message: '房间创建成功',
            room: {
                id: newRoom.id,
                name: newRoom.name,
                description: newRoom.description,
                creator: newRoom.creator
            }
        });
    }
    
    return res.status(405).json({ message: '方法不允许' });
}

// 广播房间列表更新
function broadcastRoomsUpdate() {
    const { wss } = require('../../server/wss');
    
    if (!wss) return;
    
    const roomsList = Array.from(rooms.values()).map(room => ({
        id: room.id,
        name: room.name,
        description: room.description,
        creator: room.creator,
        userCount: room.users.size
    }));
    
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({
                type: 'ROOMS_UPDATE',
                rooms: roomsList
            }));
        }
    });
}
