
/* ==========================================
   4MS3 V2 — CLASS CHAT
========================================== */

(() => {
    const messagesContainer = document.getElementById("chatMessages");
    const chatForm = document.getElementById("chatForm");

    if (!messagesContainer || !chatForm) return;

    const chatInput = document.getElementById("chatInput");
    const sendButton = document.getElementById("sendMessageButton");
    const refreshButton = document.getElementById("refreshChatButton");
    const scrollBottomButton = document.getElementById("scrollBottomButton");
    const charCount = document.getElementById("chatCharCount");
    const chatStatus = document.getElementById("chatStatus");
    const loginOverlay = document.getElementById("chatLoginOverlay");

    let currentMember = null;
    let messages = [];
    let isSending = false;
    let isLoading = false;

    const POLL_INTERVAL = 5000;

    // ==========================================
    // DATE FORMATTING
    // ==========================================

    function getDateLabel(date) {
        const now = new Date();
        const today = new Date(now);
        today.setHours(0, 0, 0, 0);

        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        const messageDate = new Date(date);
        const messageDay = new Date(messageDate);
        messageDay.setHours(0, 0, 0, 0);

        if (messageDay.getTime() === today.getTime()) {
            return "TODAY";
        }

        if (messageDay.getTime() === yesterday.getTime()) {
            return "YESTERDAY";
        }

        return messageDate.toLocaleDateString(undefined, {
            day: "numeric",
            month: "long",
            year: "numeric"
        }).toUpperCase();
    }

    function getTimeLabel(date) {
        return new Date(date).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    function setStatus(message) {
        chatStatus.textContent = message || "";
    }

    // ==========================================
    // GUEST / MEMBER DETECTION
    // ==========================================

    async function initializeChat() {
        try {
            const response = await fetch("/api/me");

            if (!response.ok) {
                window.location.replace("login.html");
                return;
            }

            const data = await response.json();

            if (data.guest || data.member?.role === "guest") {
                loginOverlay.hidden = false;
                return;
            }

            if (!data.member) {
                window.location.replace("login.html");
                return;
            }

            currentMember = data.member;

            await loadMessages();

            setInterval(() => {
                loadMessages(true);
            }, POLL_INTERVAL);

        } catch (error) {
            console.error("Chat initialization failed:", error);
            setStatus("Could not connect to the chat. Please refresh.");
        }
    }

    // ==========================================
    // LOAD MESSAGES
    // ==========================================

    async function loadMessages(silent = false) {
        if (isLoading || !currentMember) return;

        isLoading = true;

        const wasNearBottom =
            messagesContainer.scrollHeight -
            messagesContainer.scrollTop -
            messagesContainer.clientHeight < 100;

        try {
            const response = await fetch("/api/chat/messages");

            if (response.status === 401 || response.status === 403) {
                throw new Error("Your chat session has expired. Please log in again.");
            }

            if (!response.ok) {
                throw new Error("Could not load messages.");
            }

            const data = await response.json();

            messages = data.messages || [];

            // Mark the latest loaded messages as read
const latestMessageTime = messages.reduce((latest, message) => {
    const time = new Date(message.created_at).getTime();
    return Number.isFinite(time) ? Math.max(latest, time) : latest;
}, Date.now());

localStorage.setItem(
    `chatLastRead_${currentMember.id}`,
    new Date(latestMessageTime).toISOString()
);

            updateMessages();

            if (wasNearBottom || !silent) {
                scrollToBottom();
            }

            setStatus("");

        } catch (error) {
            console.error("Chat loading error:", error);

            if (!silent) {
                setStatus(error.message);
            }

        } finally {
    isLoading = false;

    // Remove the initial loading screen after the request finishes.
    messagesContainer.querySelector(".chat-loading")?.remove();
}
    }

    // ==========================================
    // DISPLAY MESSAGES
    // ==========================================



function updateMessages() {
    const existing = new Map();

    messagesContainer.querySelectorAll(".chat-message[data-message-id]")
        .forEach(element => {
            existing.set(element.dataset.messageId, element);
        });

    const visibleIds = new Set();

    if (messages.length === 0) {
        messagesContainer.querySelectorAll(
            ".chat-message, .chat-date-divider, .chat-empty"
        ).forEach(element => element.remove());

        const empty = document.createElement("div");
        empty.className = "chat-empty";
        empty.textContent =
            "It's quiet in here... Be the first to send a message!";

        messagesContainer.appendChild(empty);
        return;
    }

    let lastDate = "";

    messages.forEach(message => {
        const id = String(message.id);
        visibleIds.add(id);

        const dateLabel = getDateLabel(message.created_at);

        // Existing messages are never recreated or moved.
        if (existing.has(id)) {
            lastDate = dateLabel;
            return;
        }

        // Add a date divider only when the date changes.
        if (lastDate !== dateLabel) {
            const divider = document.createElement("div");
            divider.className = "chat-date-divider";
            divider.dataset.dateLabel = dateLabel;

            const label = document.createElement("span");
            label.textContent = dateLabel;

            divider.appendChild(label);
            messagesContainer.appendChild(divider);
        }

        const element = createMessageElement(message);
        element.dataset.messageId = id;

        messagesContainer.appendChild(element);
        lastDate = dateLabel;
    });

    // Remove messages deleted by the administrator.
    existing.forEach((element, id) => {
        if (!visibleIds.has(id)) {
            element.remove();
        }
    });

    messagesContainer.querySelectorAll(".chat-empty")
        .forEach(element => element.remove());
}


function createMessageElement(message) {
    const element = document.createElement("div");

    const isOwn =
        Number(message.member_id) === Number(currentMember.id);

    const gender = message.gender === "girl" ? "girl" : "boy";

    element.className =
        `chat-message ${gender}${isOwn ? " own-message" : ""}`;

    const author = document.createElement("div");
    author.className = "chat-message-author";
    author.textContent = message.full_name || "Unknown member";

    const banner = document.createElement("div");
    banner.className = "chat-message-banner";

    const text = document.createElement("div");
    text.className = "chat-message-text";
    text.textContent = message.message;

    banner.appendChild(text);

    const time = document.createElement("div");
    time.className = "chat-message-time";
    time.textContent = getTimeLabel(message.created_at);

    element.append(author, banner, time);

    if (currentMember.role === "admin") {
        const deleteButton = document.createElement("button");

        deleteButton.type = "button";
        deleteButton.className = "chat-delete-button";
        deleteButton.textContent = "DELETE";

        deleteButton.addEventListener("click", () => {
            deleteMessage(message.id);
        });

        element.appendChild(deleteButton);
    }

    return element;
}





    // ==========================================
    // SEND MESSAGE
    // ==========================================

    chatForm.addEventListener("submit", async event => {
        event.preventDefault();

        if (isSending || !currentMember) return;

        const message = chatInput.value.trim();

        if (!message) return;

        if (message.length > 1000) {
            setStatus("Messages cannot exceed 1000 characters.");
            return;
        }

        isSending = true;
        sendButton.disabled = true;

        try {
            const response = await fetch("/api/chat/messages", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ message })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Message could not be sent.");
            }

            chatInput.value = "";
            updateComposer();

            setStatus("");

            await loadMessages();

        } catch (error) {
            setStatus(error.message);

        } finally {
            isSending = false;
            sendButton.disabled = false;
            chatInput.focus();
        }
    });

    // ==========================================
    // DELETE MESSAGE (ADMIN)
    // ==========================================

    async function deleteMessage(id) {
        if (currentMember?.role !== "admin") return;

        if (!confirm("Are you sure you want to delete this message?")) {
            return;
        }

        try {
            const response = await fetch(
                `/api/admin/chat/messages/${id}`,
                { method: "DELETE" }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not delete message.");
            }

            setStatus("");
            await loadMessages();

        } catch (error) {
            setStatus(error.message);
        }
    }

    // ==========================================
    // COMPOSER
    // ==========================================

    function updateComposer() {
        charCount.textContent = `${chatInput.value.length}/1000`;

        chatInput.style.height = "auto";

        chatInput.style.height =
            Math.min(chatInput.scrollHeight, 120) + "px";
    }

    chatInput.addEventListener("input", updateComposer);

    chatInput.addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            chatForm.requestSubmit();
        }
    });

    // ==========================================
    // SCROLL CONTROLS
    // ==========================================

    function scrollToBottom() {
        messagesContainer.scrollTop =
            messagesContainer.scrollHeight;
    }

    messagesContainer.addEventListener("scroll", () => {
        const distance =
            messagesContainer.scrollHeight -
            messagesContainer.scrollTop -
            messagesContainer.clientHeight;

        scrollBottomButton.hidden = distance < 150;
    });

    scrollBottomButton.addEventListener("click", scrollToBottom);

    // ==========================================
    // MANUAL REFRESH
    // ==========================================

    refreshButton.addEventListener("click", async () => {
        refreshButton.disabled = true;

        await loadMessages();

        refreshButton.disabled = false;
    });

    // START CHAT
    initializeChat();

})();
