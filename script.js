
const chat = document.getElementById("chat");
const userInput = document.getElementById("userInput");
const sendBtn = document.getElementById("sendBtn");
const clearBtn = document.getElementById("clearBtn");
const storageStatus = document.getElementById("storageStatus");
const storageKey = "victoria-chat-history-v1";
const welcomeMessage = chat.querySelector(".message.assistant").innerText.trim();
let conversation = [];
let isSending = false;

async function sendMessage() {
    const message = userInput.value.trim();

    if (message === "" || isSending) {
        return;
    }

    addMessage(message, "user");
    userInput.value = "";
    isSending = true;
    setControlsDisabled(true);

    try {
        const response = await fetch("/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message })
        });
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "The offline helper couldn't answer.");
        }
        if (typeof data.reply !== "string" || data.reply.trim() === "") {
            throw new Error("The Python app returned an empty answer.");
        }
        if (data.search_url !== undefined && !isGoogleSearchUrl(data.search_url)) {
            throw new Error("The app returned an invalid Google Search link.");
        }

        addMessage(data.reply, "assistant", data.search_url);
    } catch (error) {
        const messageText = error instanceof TypeError
            ? "Can't reach the local Python app. Start it with: .\\.venv\\Scripts\\python.exe app.py"
            : error.message;
        addMessage(messageText || "The offline helper couldn't answer. Please try again.", "assistant");
    } finally {
        isSending = false;
        setControlsDisabled(false);
        userInput.focus();
    }
}

function addMessage(text, sender, searchUrl) {
    const message = { text, sender };
    if (searchUrl) {
        message.searchUrl = searchUrl;
    }

    conversation.push(message);
    renderMessage(message);
    saveConversation();
}

function renderMessage(message) {
    const messageDiv = document.createElement("div");
    messageDiv.classList.add("message", message.sender);
    messageDiv.textContent = message.text;

    if (message.searchUrl) {
        const link = document.createElement("a");
        link.href = message.searchUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Open Google Search results";
        messageDiv.appendChild(link);
    }

    chat.appendChild(messageDiv);
    chat.scrollTop = chat.scrollHeight;
}

function renderConversation() {
    chat.replaceChildren();
    conversation.forEach(renderMessage);
}

function isStoredMessage(value) {
    return value !== null &&
        typeof value === "object" &&
        typeof value.text === "string" &&
        (value.sender === "user" || value.sender === "assistant") &&
        (value.searchUrl === undefined || isGoogleSearchUrl(value.searchUrl));
}

function restoreConversation() {
    let savedConversation;

    try {
        savedConversation = localStorage.getItem(storageKey);
    } catch (error) {
        console.error("Could not read the saved conversation:", error);
        conversation = [{ text: welcomeMessage, sender: "assistant" }];
        renderConversation();
        storageStatus.textContent = "Browser storage is unavailable. This chat may not be saved after closing.";
        return;
    }

    if (savedConversation === null) {
        conversation = [{ text: welcomeMessage, sender: "assistant" }];
        renderConversation();
        return;
    }

    try {
        const savedMessages = JSON.parse(savedConversation);
        if (!Array.isArray(savedMessages) || !savedMessages.every(isStoredMessage)) {
            throw new Error("Saved chat history has an invalid format.");
        }

        conversation = savedMessages;
        renderConversation();
        storageStatus.textContent = "Saved conversation restored. It stays only in this browser on this device.";
    } catch (error) {
        console.error("Could not restore the saved conversation:", error);
        conversation = [{ text: welcomeMessage, sender: "assistant" }];
        renderConversation();
        storageStatus.textContent = "Saved chat could not be read. Existing browser data was not deleted.";
    }
}

function saveConversation() {
    try {
        localStorage.setItem(storageKey, JSON.stringify(conversation));
        storageStatus.textContent = "Conversation auto-saved only in this browser on this device.";
    } catch (error) {
        console.error("Could not save the conversation:", error);
        storageStatus.textContent = "Auto-save failed. Browser storage may be full or disabled; this chat may not persist.";
    }
}

function isGoogleSearchUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === "https:" &&
            url.hostname === "www.google.com" &&
            url.pathname === "/search";
    } catch {
        return false;
    }
}

function setControlsDisabled(disabled) {
    sendBtn.disabled = disabled;
    clearBtn.disabled = disabled;
    userInput.disabled = disabled;
}

sendBtn.addEventListener("click", sendMessage);
restoreConversation();

userInput.addEventListener("keydown", function(event) {
    if (event.key === "Enter") {
        sendMessage();
    }
});

clearBtn.addEventListener("click", function() {
    conversation = [{ text: welcomeMessage, sender: "assistant" }];
    renderConversation();

    try {
        localStorage.removeItem(storageKey);
        storageStatus.textContent = "Conversation cleared from this browser. New messages will auto-save.";
    } catch (error) {
        console.error("Could not clear the saved conversation:", error);
        storageStatus.textContent = "Couldn't clear saved chat from browser storage.";
    }
});
