import { createRoot } from "react-dom/client";
import { usePartySocket } from "partysocket/react";
import React, { useState, useEffect, useRef } from "react";
import {
	BrowserRouter,
	Routes,
	Route,
	Navigate,
	useParams,
} from "react-router";
import { nanoid } from "nanoid";

import { names, type ChatMessage, type Message } from "../shared";

const FILE_SIZE_LIMIT = 5 * 1024 * 1024; // 5 MB

function readFileAsDataURL(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(reader.result as string);
		reader.onerror = reject;
		reader.readAsDataURL(file);
	});
}

function FileMessage({ message }: { message: ChatMessage }) {
	const isImage = message.fileType?.startsWith("image/");
	if (isImage) {
		return (
			<a href={message.content} download={message.fileName} className="file-img-link">
				<img src={message.content} alt={message.fileName} className="file-img" />
				<span className="file-name">{message.fileName}</span>
			</a>
		);
	}
	return (
		<a href={message.content} download={message.fileName} className="file-download">
			<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
				<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
				<polyline points="7 10 12 15 17 10" />
				<line x1="12" y1="15" x2="12" y2="3" />
			</svg>
			{message.fileName}
		</a>
	);
}


function useTheme() {
	const [theme, setTheme] = useState<"light" | "dark">(() => {
		if (typeof window !== "undefined") {
			return (localStorage.getItem("theme") as "light" | "dark") ??
				(window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
		}
		return "light";
	});

	useEffect(() => {
		document.documentElement.setAttribute("data-theme", theme);
		localStorage.setItem("theme", theme);
	}, [theme]);

	return { theme, toggle: () => setTheme(t => t === "light" ? "dark" : "light") };
}

function App() {
	const [name] = useState(names[Math.floor(Math.random() * names.length)]);
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [seenBy, setSeenBy] = useState<Record<string, string>>({});
	const { room } = useParams();
	const { theme, toggle } = useTheme();
	const messagesEndRef = useRef<HTMLDivElement>(null);
	const fileInputRef = useRef<HTMLInputElement>(null);
	const [fileError, setFileError] = useState<string | null>(null);

	useEffect(() => {
		messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [messages]);

	const socket = usePartySocket({
		party: "chat",
		room,
		onMessage: (evt) => {
			const message = JSON.parse(evt.data as string) as Message;
			if (message.type === "seen") {
				if (message.user !== name) {
					setSeenBy((prev) => ({ ...prev, [message.user]: message.messageId }));
				}
				return;
			}
			if (message.type === "add") {
				const foundIndex = messages.findIndex((m) => m.id === message.id);
				const chatMsg: ChatMessage = {
					id: message.id,
					content: message.content,
					user: message.user,
					role: message.role,
					kind: message.kind,
					fileName: message.fileName,
					fileType: message.fileType,
				};
				if (foundIndex === -1) {
					setMessages((messages) => [...messages, chatMsg]);
				} else {
					setMessages((messages) =>
						messages
							.slice(0, foundIndex)
							.concat(chatMsg)
							.concat(messages.slice(foundIndex + 1)),
					);
				}
				// acknowledge we've seen the new message
				if (message.user !== name) {
					socket.send(JSON.stringify({ type: "seen", messageId: message.id, user: name } satisfies Message));
				}
			} else if (message.type === "update") {
				setMessages((messages) =>
					messages.map((m) =>
						m.id === message.id
							? {
									id: message.id,
									content: message.content,
									user: message.user,
									role: message.role,
									kind: message.kind,
									fileName: message.fileName,
									fileType: message.fileType,
								}
							: m,
					),
				);
			} else {
				// received full history on connect — acknowledge last message
				setMessages(message.messages);
				const last = message.messages.at(-1);
				if (last) {
					socket.send(JSON.stringify({ type: "seen", messageId: last.id, user: name } satisfies Message));
				}
			}
		},
	});

	const sendMessage = (chatMessage: ChatMessage) => {
		setMessages((messages) => [...messages, chatMessage]);
		socket.send(
			JSON.stringify({
				type: "add",
				...chatMessage,
			} satisfies Message),
		);
	};

	const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (!file) return;
		if (file.size > FILE_SIZE_LIMIT) {
			setFileError(`File too large (max 5 MB)`);
			e.target.value = "";
			return;
		}
		setFileError(null);
		const dataUrl = await readFileAsDataURL(file);
		const chatMessage: ChatMessage = {
			id: nanoid(8),
			content: dataUrl,
			user: name,
			role: "user",
			kind: "file",
			fileName: file.name,
			fileType: file.type,
		};
		sendMessage(chatMessage);
		e.target.value = "";
	};

	// ID of the latest *my* message that at least one other user has seen
	const seenMessageId = (() => {
		const othersSeen = new Set(Object.values(seenBy));
		for (let i = messages.length - 1; i >= 0; i--) {
			if (messages[i].user === name && othersSeen.has(messages[i].id)) {
				return messages[i].id;
			}
		}
		return null;
	})();

	return (
		<div className="app-shell">
			<aside className="sidebar">
				<div>
					<h4>Chat</h4>
					<p>Powered by Durable Objects — one process, one machine, very close to you.</p>
				</div>
				<p style={{ fontSize: "0.8rem", color: "rgb(var(--gray))" }}>
					Chatting as <strong style={{ color: "rgb(var(--gray-dark))" }}>{name}</strong>
				</p>
				<div className="theme-toggle">
					<button onClick={toggle} aria-label="Toggle theme">
						{theme === "light" ? "Dark mode" : "Light mode"}
					</button>
				</div>
			</aside>

			<div className="chat-messages">
				{messages.map((message) => (
					<div
						key={message.id}
						className={`message ${message.user === name ? "mine" : "theirs"}`}
					>
						{message.user !== name && (
							<span className="message-meta">{message.user}</span>
						)}
						<div className="message-bubble">
							{message.kind === "file"
								? <FileMessage message={message} />
								: message.content
							}
						</div>
						{message.id === seenMessageId && (
							<span className="seen-label">Seen</span>
						)}
					</div>
				))}
				<div ref={messagesEndRef} />
			</div>

			<div className="chat-input-bar">
				{fileError && <p className="file-error">{fileError}</p>}
				<form
					className="chat-input-form"
					onSubmit={(e) => {
						e.preventDefault();
						const content = e.currentTarget.elements.namedItem(
							"content",
						) as HTMLInputElement;
						if (!content.value.trim()) return;
						const chatMessage: ChatMessage = {
							id: nanoid(8),
							content: content.value,
							user: name,
							role: "user",
							kind: "text",
						};
						sendMessage(chatMessage);
						content.value = "";
					}}
				>
					<input
						type="text"
						name="content"
						className="chat-input"
						placeholder={`Message as ${name}…`}
						autoComplete="off"
					/>
					<button
						type="button"
						className="chat-file-btn"
						title="Attach file"
						onClick={() => fileInputRef.current?.click()}
					>
						<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
							<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
						</svg>
					</button>
					<input
						ref={fileInputRef}
						type="file"
						className="chat-file-input"
						onChange={handleFileChange}
					/>
					<button type="submit" className="chat-send-btn">Send</button>
				</form>
			</div>
		</div>
	);
}

// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
createRoot(document.getElementById("root")!).render(
	<BrowserRouter>
		<Routes>
			<Route path="/" element={<Navigate to={`/${nanoid()}`} />} />
			<Route path="/:room" element={<App />} />
			<Route path="*" element={<Navigate to="/" />} />
		</Routes>
	</BrowserRouter>,
);
