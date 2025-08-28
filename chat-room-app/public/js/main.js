document.addEventListener('DOMContentLoaded', () => {
    // DOM元素
    const loginScreen = document.getElementById('login-screen');
    const chatApp = document.getElementById('chat-app');
    const loginForm = document.getElementById('login-form');
    const usernameInput = document.getElementById('username');
    const userDisplayName = document.getElementById('user-display-name');
    const messagesList = document.getElementById('messages-list');
    const messageForm = document.getElementById('message-form');
    const messageInput = document.getElementById('message-input');
    const roomsList = document.getElementById('rooms-list');
    const usersList = document.getElementById('users-list');
    const userCount = document.getElementById('user-count');
    const currentRoomDisplay = document.getElementById('current-room-display');
    const createRoomBtn = document.getElementById('create-room-btn');
    const mobileCreateRoomBtn = document.getElementById('mobile-create-room-btn');
    const createRoomModal = document.getElementById('create-room-modal');
    const closeCreateRoomModal = document.getElementById('close-create-room-modal');
    const createRoomForm = document.getElementById('create-room-form');
    const roomNameInput = document.getElementById('room-name');
    const roomDescriptionInput = document.getElementById('room-description');
    const logoutBtn = document.getElementById('logout-btn');
    const userActionsMenu = document.getElementById('user-actions-menu');
    const privateChatSidebar = document.getElementById('private-chat-sidebar');
    const privateChatUsername = document.getElementById('private-chat-username');
    const privateMessagesList = document.getElementById('private-messages-list');
    const privateMessageForm = document.getElementById('private-message-form');
    const privateMessageInput = document.getElementById('private-message-input');
    const closePrivateChat = document.getElementById('close-private-chat');
    const notification = document.getElementById('notification');
    const notificationMessage = document.getElementById('notification-message');
    const notificationIcon = document.getElementById('notification-icon');
    const mobileRoomsBtn = document.getElementById('mobile-rooms-btn');
    const mobileUsersBtn = document.getElementById('mobile-users-btn');

    // 应用状态
    let state = {
        username: '',
        isAdmin: false,
        currentRoom: null,
        rooms: [],
        users: [],
        messages: [],
        privateChats: {},
        currentPrivateChat: null,
        socket: null
    };

    // API基础URL
    const API_BASE_URL = '/api';

    // 初始化应用
    function initApp() {
        setupEventListeners();
        autoResizeTextarea(messageInput);
        autoResizeTextarea(privateMessageInput);
    }

    // 设置事件监听器
    function setupEventListeners() {
        // 登录表单提交
        loginForm.addEventListener('submit', handleLogin);
        
        // 消息表单提交
        messageForm.addEventListener('submit', handleSendMessage);
        
        // 创建房间按钮
        createRoomBtn.addEventListener('click', () => createRoomModal.classList.remove('hidden'));
        mobileCreateRoomBtn.addEventListener('click', () => createRoomModal.classList.remove('hidden'));
        
        // 关闭创建房间模态框
        closeCreateRoomModal.addEventListener('click', () => createRoomModal.classList.add('hidden'));
        
        // 创建房间表单提交
        createRoomForm.addEventListener('submit', handleCreateRoom);
        
        // 登出
        logoutBtn.addEventListener('click', handleLogout);
        
        // 关闭私聊
        closePrivateChat.addEventListener('click', closePrivateChatSidebar);
        
        // 私聊表单提交
        privateMessageForm.addEventListener('submit', handleSendPrivateMessage);
        
        // 移动端按钮
        mobileRoomsBtn.addEventListener('click', toggleMobileRooms);
        mobileUsersBtn.addEventListener('click', toggleMobileUsers);
        
        // 点击页面其他地方关闭用户操作菜单
        document.addEventListener('click', (e) => {
            if (!e.target.closest('#user-actions-menu') && !e.target.closest('.user-item')) {
                userActionsMenu.classList.add('hidden');
            }
        });
    }

    // 处理登录
    async function handleLogin(e) {
        e.preventDefault();
        
        const username = usernameInput.value.trim();
        if (!username) return;
        
        try {
            // 检查用户名是否已存在
            const response = await fetch(`${API_BASE_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                state.username = username;
                state.isAdmin = username.startsWith('19qdxmtyjya!');
                
                userDisplayName.textContent = username;
                loginScreen.classList.add('hidden');
                chatApp.classList.remove('hidden');
                
                // 连接到WebSocket
                connectWebSocket();
                
                // 获取房间列表
                fetchRooms();
            } else {
                showNotification(data.message, 'error');
            }
        } catch (error) {
            console.error('登录失败:', error);
            showNotification('登录失败，请重试', 'error');
        }
    }

    // 连接到WebSocket
    function connectWebSocket() {
        // 确定WebSocket协议（根据当前页面协议）
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/api/ws?username=${encodeURIComponent(state.username)}`;
        
        state.socket = new WebSocket(wsUrl);
        
        state.socket.onopen = () => {
            console.log('WebSocket连接已建立');
            showNotification('已连接到聊天室', 'success');
        };
        
        state.socket.onmessage = (event) => {
            const data = JSON.parse(event.data);
            handleWebSocketMessage(data);
        };
        
        state.socket.onclose = () => {
            console.log('WebSocket连接已关闭');
            showNotification('与服务器的连接已断开', 'error');
            
            // 尝试重新连接
            setTimeout(connectWebSocket, 5000);
        };
        
        state.socket.onerror = (error) => {
            console.error('WebSocket错误:', error);
            showNotification('连接出错，请重试', 'error');
        };
    }

    // 处理WebSocket消息
    function handleWebSocketMessage(data) {
        switch (data.type) {
            case 'ROOMS_UPDATE':
                state.rooms = data.rooms;
                renderRoomsList();
                break;
                
            case 'ROOM_USERS_UPDATE':
                if (state.currentRoom && state.currentRoom.id === data.roomId) {
                    state.users = data.users;
                    renderUsersList();
                    userCount.textContent = state.users.length;
                }
                break;
                
            case 'NEW_MESSAGE':
                if (state.currentRoom && state.currentRoom.id === data.roomId) {
                    state.messages.push(data.message);
                    renderMessages();
                    scrollToBottom(messagesList);
                }
                break;
                
            case 'USER_JOINED':
                if (state.currentRoom && state.currentRoom.id === data.roomId) {
                    showNotification(`${data.user} 加入了房间`, 'info');
                }
                break;
                
            case 'USER_LEFT':
                if (state.currentRoom && state.currentRoom.id === data.roomId) {
                    showNotification(`${data.user} 离开了房间`, 'info');
                }
                break;
                
            case 'USER_KICKED':
                if (data.kickedUser === state.username) {
                    leaveRoom();
                    showNotification('你已被管理员踢出房间', 'error');
                } else if (state.currentRoom && state.currentRoom.id === data.roomId) {
                    showNotification(`${data.kickedUser} 已被踢出房间`, 'info');
                }
                break;
                
            case 'USER_MUTED':
                if (data.mutedUser === state.username) {
                    showNotification('你已被管理员禁言', 'error');
                } else if (state.currentRoom && state.currentRoom.id === data.roomId) {
                    showNotification(`${data.mutedUser} 已被禁言`, 'info');
                }
                break;
                
            case 'USER_UNMUTED':
                if (data.unmutedUser === state.username) {
                    showNotification('你已被解除禁言', 'success');
                } else if (state.currentRoom && state.currentRoom.id === data.roomId) {
                    showNotification(`${data.unmutedUser} 已被解除禁言`, 'info');
                }
                break;
                
            case 'PRIVATE_MESSAGE':
                const { sender, receiver, content, timestamp } = data.message;
                const otherUser = sender === state.username ? receiver : sender;
                
                // 确保私聊对象存在于状态中
                if (!state.privateChats[otherUser]) {
                    state.privateChats[otherUser] = [];
                }
                
                // 添加消息
                state.privateChats[otherUser].push({
                    sender,
                    content,
                    timestamp
                });
                
                // 如果当前正在与该用户私聊，则更新UI
                if (state.currentPrivateChat === otherUser) {
                    renderPrivateMessages();
                    scrollToBottom(privateMessagesList);
                } else {
                    // 否则显示通知
                    showNotification(`收到来自 ${otherUser} 的私聊消息`, 'info');
                    
                    // 更新用户列表中的未读指示
                    updateUnreadPrivateMessageIndicator(otherUser);
                }
                break;
                
            default:
                console.log('未知消息类型:', data.type);
        }
    }

    // 获取房间列表
    async function fetchRooms() {
        try {
            const response = await fetch(`${API_BASE_URL}/rooms`);
            const data = await response.json();
            
            if (response.ok) {
                state.rooms = data.rooms;
                renderRoomsList();
                
                // 如果有房间，自动加入第一个房间
                if (state.rooms.length > 0 && !state.currentRoom) {
                    joinRoom(state.rooms[0].id);
                }
            } else {
                showNotification(data.message, 'error');
            }
        } catch (error) {
            console.error('获取房间列表失败:', error);
            showNotification('获取房间列表失败', 'error');
        }
    }

    // 渲染房间列表
    function renderRoomsList() {
        roomsList.innerHTML = '';
        
        if (state.rooms.length === 0) {
            const emptyState = document.createElement('div');
            emptyState.className = 'text-center text-gray-500 text-sm py-4';
            emptyState.innerHTML = '<p>暂无房间，请创建一个新房间</p>';
            roomsList.appendChild(emptyState);
            return;
        }
        
        state.rooms.forEach(room => {
            const roomElement = document.createElement('div');
            roomElement.className = `flex items-center gap-2 p-2 rounded-lg cursor-pointer transition-colors ${state.currentRoom?.id === room.id ? 'bg-blue-50 text-primary' : 'hover:bg-gray-100'}`;
            
            roomElement.innerHTML = `
                <i class="fa fa-comments-o"></i>
                <div class="flex-1 min-w-0">
                    <p class="font-medium text-sm truncate">${room.name}</p>
                    <p class="text-xs text-gray-500 truncate">${room.description || '无描述'}</p>
                </div>
                <span class="bg-gray-200 text-gray-700 text-xs px-1.5 py-0.5 rounded-full">${room.userCount}</span>
            `;
            
            roomElement.addEventListener('click', () => joinRoom(room.id));
            roomsList.appendChild(roomElement);
        });
    }

    // 加入房间
    async function joinRoom(roomId) {
        if (state.currentRoom?.id === roomId) return;
        
        try {
            const response = await fetch(`${API_BASE_URL}/rooms/${roomId}/join`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: state.username })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                // 离开当前房间（如果有）
                if (state.currentRoom) {
                    leaveRoom();
                }
                
                // 更新状态
                state.currentRoom = data.room;
                state.users = data.users;
                state.messages = data.messages;
                
                // 更新UI
                currentRoomDisplay.textContent = state.currentRoom.name;
                renderUsersList();
                renderMessages();
                userCount.textContent = state.users.length;
                
                // 滚动到消息底部
                scrollToBottom(messagesList);
                
                showNotification(`已加入房间: ${state.currentRoom.name}`, 'success');
            } else {
                showNotification(data.message, 'error');
            }
        } catch (error) {
            console.error('加入房间失败:', error);
            showNotification('加入房间失败', 'error');
        }
    }

    // 离开房间
    async function leaveRoom() {
        if (!state.currentRoom) return;
        
        try {
            await fetch(`${API_BASE_URL}/rooms/${state.currentRoom.id}/leave`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: state.username })
            });
            
            // 重置状态
            state.currentRoom = null;
            state.users = [];
            state.messages = [];
            
            // 更新UI
            currentRoomDisplay.textContent = '';
            usersList.innerHTML = '';
            messagesList.innerHTML = '';
            userCount.textContent = '0';
        } catch (error) {
            console.error('离开房间失败:', error);
        }
    }

    // 渲染用户列表
    function renderUsersList() {
        usersList.innerHTML = '';
        
        if (state.users.length === 0) {
            const emptyState = document.createElement('div');
            emptyState.className = 'text-center text-gray-500 text-sm py-4';
            emptyState.textContent = '房间内暂无其他成员';
            usersList.appendChild(emptyState);
            return;
        }
        
        state.users.forEach(user => {
            const userElement = document.createElement('div');
            userElement.className = `user-item flex items-center gap-2 p-2 rounded-lg cursor-pointer transition-colors hover:bg-gray-100 ${user.username === state.username ? 'bg-gray-100' : ''}`;
            
            // 管理员标识
            const isAdmin = user.username.startsWith('19qdxmtyjya!');
            // 禁言标识
            const isMuted = user.isMuted;
            
            userElement.innerHTML = `
                <img src="https://picsum.photos/seed/${user.username}/40/40" alt="${user.username}" class="w-8 h-8 rounded-full object-cover">
                <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-1">
                        <p class="font-medium text-sm truncate ${user.username === state.username ? 'text-primary' : ''}">
                            ${user.username === state.username ? `${user.username} (你)` : user.username}
                        </p>
                        ${isAdmin ? '<span class="bg-red-100 text-red-700 text-xs px-1.5 py-0.5 rounded-full">管理员</span>' : ''}
                        ${isMuted ? '<span class="bg-yellow-100 text-yellow-700 text-xs px-1.5 py-0.5 rounded-full">已禁言</span>' : ''}
                    </div>
                </div>
                ${state.privateChats[user.username] && state.privateChats[user.username].some(m => !m.read) ? 
                    '<span class="bg-accent text-white text-xs w-4 h-4 rounded-full flex items-center justify-center">!</span>' : ''}
            `;
            
            // 点击用户显示操作菜单（不是自己）
            if (user.username !== state.username) {
                userElement.addEventListener('click', (e) => {
                    e.stopPropagation();
                    showUserActionsMenu(e, user);
                });
            }
            
            usersList.appendChild(userElement);
        });
    }

    // 显示用户操作菜单
    function showUserActionsMenu(event, user) {
        const { left, top } = event.currentTarget.getBoundingClientRect();
        
        // 定位菜单
        userActionsMenu.style.left = `${left}px`;
        userActionsMenu.style.top = `${top + event.currentTarget.offsetHeight}px`;
        userActionsMenu.classList.remove('hidden');
        
        // 获取菜单按钮
        const privateChatBtn = userActionsMenu.querySelector('.private-chat-btn');
        const muteUserBtn = userActionsMenu.querySelector('.mute-user-btn');
        const unmuteUserBtn = userActionsMenu.querySelector('.unmute-user-btn');
        const kickUserBtn = userActionsMenu.querySelector('.kick-user-btn');
        
        // 重置按钮状态
        muteUserBtn.classList.add('hidden');
        unmuteUserBtn.classList.add('hidden');
        kickUserBtn.classList.add('hidden');
        
        // 如果是管理员，显示禁言/踢人按钮
        if (state.isAdmin && user.username !== state.username) {
            kickUserBtn.classList.remove('hidden');
            
            if (user.isMuted) {
                unmuteUserBtn.classList.remove('hidden');
            } else {
                muteUserBtn.classList.remove('hidden');
            }
        }
        
        // 绑定按钮事件
        privateChatBtn.onclick = () => {
            openPrivateChat(user.username);
            userActionsMenu.classList.add('hidden');
        };
        
        muteUserBtn.onclick = () => {
            muteUser(user.username);
            userActionsMenu.classList.add('hidden');
        };
        
        unmuteUserBtn.onclick = () => {
            unmuteUser(user.username);
            userActionsMenu.classList.add('hidden');
        };
        
        kickUserBtn.onclick = () => {
            kickUser(user.username);
            userActionsMenu.classList.add('hidden');
        };
    }

    // 渲染消息列表
    function renderMessages() {
        messagesList.innerHTML = '';
        
        if (state.messages.length === 0) {
            const emptyState = document.createElement('div');
            emptyState.className = 'text-center text-gray-500 text-sm py-8';
            emptyState.innerHTML = '<p>暂无消息，开始聊天吧！</p>';
            messagesList.appendChild(emptyState);
            return;
        }
        
        state.messages.forEach(message => {
            const isOwnMessage = message.sender === state.username;
            const isAdmin = message.sender.startsWith('19qdxmtyjya!');
            
            const messageElement = document.createElement('div');
            messageElement.className = `flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`;
            
            messageElement.innerHTML = `
                <div class="${isOwnMessage ? 'items-end' : 'items-start'} flex max-w-[80%] gap-2">
                    ${!isOwnMessage ? `
                        <img src="https://picsum.photos/seed/${message.sender}/40/40" alt="${message.sender}" class="w-8 h-8 rounded-full object-cover mt-1">
                    ` : ''}
                    <div>
                        ${!isOwnMessage ? `
                            <div class="flex items-center gap-1 mb-1">
                                <span class="text-xs font-medium text-gray-600">${message.sender}</span>
                                ${isAdmin ? '<span class="bg-red-100 text-red-700 text-xs px-1 rounded">管理员</span>' : ''}
                            </div>
                        ` : ''}
                        <div class="bg-white shadow-sm p-3 rounded-lg ${isOwnMessage ? 'bg-primary text-white chat-bubble-right' : 'chat-bubble-left'}">
                            <p>${escapeHtml(message.content)}</p>
                        </div>
                        <span class="text-xs text-gray-400 block mt-1 ${isOwnMessage ? 'text-right' : ''}">
                            ${formatTimestamp(message.timestamp)}
                        </span>
                    </div>
                </div>
            `;
            
            messagesList.appendChild(messageElement);
        });
    }

    // 处理发送消息
    function handleSendMessage(e) {
        e.preventDefault();
        
        if (!state.currentRoom) {
            showNotification('请先加入一个房间', 'error');
            return;
        }
        
        const content = messageInput.value.trim();
        if (!content) return;
        
        // 检查是否被禁言
        const currentUser = state.users.find(u => u.username === state.username);
        if (currentUser && currentUser.isMuted) {
            showNotification('你已被禁言，无法发送消息', 'error');
            messageInput.value = '';
            return;
        }
        
        // 发送消息
        if (state.socket && state.socket.readyState === WebSocket.OPEN) {
            state.socket.send(JSON.stringify({
                type: 'SEND_MESSAGE',
                roomId: state.currentRoom.id,
                message: {
                    sender: state.username,
                    content,
                    timestamp: new Date().toISOString()
                }
            }));
            
            // 清空输入框
            messageInput.value = '';
            adjustTextareaHeight(messageInput);
        } else {
            showNotification('连接未建立，无法发送消息', 'error');
        }
    }

    // 处理创建房间
    async function handleCreateRoom(e) {
        e.preventDefault();
        
        const name = roomNameInput.value.trim();
        const description = roomDescriptionInput.value.trim();
        
        if (!name) return;
        
        try {
            const response = await fetch(`${API_BASE_URL}/rooms`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, description, creator: state.username })
            });
            
            const data = await response.json();
            
            if (response.ok) {
                // 关闭模态框
                createRoomModal.classList.add('hidden');
                createRoomForm.reset();
                
                // 加入新创建的房间
                joinRoom(data.room.id);
                
                showNotification(`房间 "${name}" 创建成功`, 'success');
            } else {
                showNotification(data.message, 'error');
            }
        } catch (error) {
            console.error('创建房间失败:', error);
            showNotification('创建房间失败', 'error');
        }
    }

    // 处理登出
    async function handleLogout() {
        try {
            // 离开当前房间
            if (state.currentRoom) {
                await fetch(`${API_BASE_URL}/rooms/${state.currentRoom.id}/leave`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: state.username })
                });
            }
            
            // 关闭WebSocket连接
            if (state.socket) {
                state.socket.close();
            }
            
            // 重置状态
            state = {
                username: '',
                isAdmin: false,
                currentRoom: null,
                rooms: [],
                users: [],
                messages: [],
                privateChats: {},
                currentPrivateChat: null,
                socket: null
            };
            
            // 重置UI
            usernameInput.value = '';
            chatApp.classList.add('hidden');
            loginScreen.classList.remove('hidden');
            
            showNotification('已退出登录', 'info');
        } catch (error) {
            console.error('登出失败:', error);
        }
    }

    // 禁言用户
    function muteUser(username) {
        if (!state.isAdmin || !state.currentRoom) return;
        
        if (state.socket && state.socket.readyState === WebSocket.OPEN) {
            state.socket.send(JSON.stringify({
                type: 'MUTE_USER',
                roomId: state.currentRoom.id,
                username
            }));
        }
    }

    // 解除禁言用户
    function unmuteUser(username) {
        if (!state.isAdmin || !state.currentRoom) return;
        
        if (state.socket && state.socket.readyState === WebSocket.OPEN) {
            state.socket.send(JSON.stringify({
                type: 'UNMUTE_USER',
                roomId: state.currentRoom.id,
                username
            }));
        }
    }

    // 踢出用户
    function kickUser(username) {
        if (!state.isAdmin || !state.currentRoom) return;
        
        if (state.socket && state.socket.readyState === WebSocket.OPEN) {
            state.socket.send(JSON.stringify({
                type: 'KICK_USER',
                roomId: state.currentRoom.id,
                username
            }));
        }
    }

    // 打开私聊
    function openPrivateChat(username) {
        state.currentPrivateChat = username;
        privateChatUsername.textContent = username;
        
        // 标记消息为已读
        if (state.privateChats[username]) {
            state.privateChats[username].forEach(msg => {
                msg.read = true;
            });
        }
        
        // 更新UI
        privateChatSidebar.classList.remove('hidden');
        renderPrivateMessages();
        scrollToBottom(privateMessagesList);
        
        // 在移动设备上隐藏其他侧边栏
        if (window.innerWidth < 768) {
            document.querySelector('aside:first-of-type').classList.add('hidden');
        }
    }

    // 关闭私聊侧边栏
    function closePrivateChatSidebar() {
        state.currentPrivateChat = null;
        privateChatSidebar.classList.add('hidden');
        privateMessageInput.value = '';
        adjustTextareaHeight(privateMessageInput);
    }

    // 渲染私聊消息
    function renderPrivateMessages() {
        if (!state.currentPrivateChat) return;
        
        privateMessagesList.innerHTML = '';
        const messages = state.privateChats[state.currentPrivateChat] || [];
        
        if (messages.length === 0) {
            const emptyState = document.createElement('div');
            emptyState.className = 'text-center text-gray-500 text-sm py-8';
            emptyState.innerHTML = `<p>开始与 ${state.currentPrivateChat} 私聊吧！</p>`;
            privateMessagesList.appendChild(emptyState);
            return;
        }
        
        messages.forEach(message => {
            const isOwnMessage = message.sender === state.username;
            
            const messageElement = document.createElement('div');
            messageElement.className = `flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`;
            
            messageElement.innerHTML = `
                <div class="max-w-[80%]">
                    <div class="bg-white shadow-sm p-3 rounded-lg ${isOwnMessage ? 'bg-accent text-white chat-bubble-right' : 'chat-bubble-left'}">
                        <p>${escapeHtml(message.content)}</p>
                    </div>
                    <span class="text-xs text-gray-400 block mt-1 ${isOwnMessage ? 'text-right' : ''}">
                        ${formatTimestamp(message.timestamp)}
                    </span>
                </div>
            `;
            
            privateMessagesList.appendChild(messageElement);
        });
    }

    // 处理发送私聊消息
    function handleSendPrivateMessage(e) {
        e.preventDefault();
        
        if (!state.currentPrivateChat) return;
        
        const content = privateMessageInput.value.trim();
        if (!content) return;
        
        const message = {
            sender: state.username,
            receiver: state.currentPrivateChat,
            content,
            timestamp: new Date().toISOString(),
            read: false
        };
        
        // 发送消息
        if (state.socket && state.socket.readyState === WebSocket.OPEN) {
            state.socket.send(JSON.stringify({
                type: 'SEND_PRIVATE_MESSAGE',
                message
            }));
            
            // 本地添加消息
            if (!state.privateChats[state.currentPrivateChat]) {
                state.privateChats[state.currentPrivateChat] = [];
            }
            
            state.privateChats[state.currentPrivateChat].push({
                ...message,
                read: true
            });
            
            // 更新UI
            renderPrivateMessages();
            scrollToBottom(privateMessagesList);
            
            // 清空输入框
            privateMessageInput.value = '';
            adjustTextareaHeight(privateMessageInput);
        } else {
            showNotification('连接未建立，无法发送消息', 'error');
        }
    }

    // 更新私聊未读指示
    function updateUnreadPrivateMessageIndicator(username) {
        const userItems = document.querySelectorAll('.user-item');
        userItems.forEach(item => {
            const userNameElement = item.querySelector('p');
            if (userNameElement && userNameElement.textContent.includes(username)) {
                let indicator = item.querySelector('span.bg-accent');
                if (!indicator) {
                    indicator = document.createElement('span');
                    indicator.className = 'bg-accent text-white text-xs w-4 h-4 rounded-full flex items-center justify-center';
                    indicator.textContent = '!';
                    item.appendChild(indicator);
                }
            }
        });
    }

    // 显示通知
    function showNotification(message, type = 'info') {
        notificationMessage.textContent = message;
        
        // 设置图标和颜色
        switch (type) {
            case 'success':
                notificationIcon.className = 'fa fa-check-circle text-green-500';
                break;
            case 'error':
                notificationIcon.className = 'fa fa-exclamation-circle text-red-500';
                break;
            case 'warning':
                notificationIcon.className = 'fa fa-exclamation-triangle text-yellow-500';
                break;
            default:
                notificationIcon.className = 'fa fa-info-circle text-primary';
        }
        
        // 显示通知
        notification.classList.remove('translate-y-20', 'opacity-0');
        
        // 3秒后隐藏
        setTimeout(() => {
            notification.classList.add('translate-y-20', 'opacity-0');
        }, 3000);
    }

    // 自动调整文本框高度
    function autoResizeTextarea(textarea) {
        textarea.addEventListener('input', () => adjustTextareaHeight(textarea));
        adjustTextareaHeight(textarea);
    }

    function adjustTextareaHeight(textarea) {
        textarea.style.height = 'auto';
        textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
    }

    // 滚动到底部
    function scrollToBottom(element) {
        element.scrollTop = element.scrollHeight;
    }

    // 格式化时间戳
    function formatTimestamp(timestamp) {
        const date = new Date(timestamp);
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    // 转义HTML防止XSS
    function escapeHtml(unsafe) {
        return unsafe
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    // 移动端切换房间列表显示
    function toggleMobileRooms() {
        const sidebar = document.querySelector('aside:first-of-type');
        sidebar.classList.toggle('hidden');
        privateChatSidebar.classList.add('hidden');
    }

    // 移动端切换用户列表显示
    function toggleMobileUsers() {
        // 在移动视图下，用户列表和房间列表在同一个侧边栏
        toggleMobileRooms();
    }

    // 初始化应用
    initApp();
});
