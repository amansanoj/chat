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
	const { room } = useParams();
	const { theme, toggle } = useTheme();
	const messagesEndRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [messages]);

	const socket = usePartySocket({
		party: "chat",
		room,
		onMessage: (evt) => {
			const message = JSON.parse(evt.data as string) as Message;
			if (message.type === "add") {
				const foundIndex = messages.findIndex((m) => m.id === message.id);
				if (foundIndex === -1) {
					setMessages((messages) => [
						...messages,
						{
							id: message.id,
							content: message.content,
							user: message.user,
							role: message.role,
						},
					]);
				} else {
					setMessages((messages) => {
						return messages
							.slice(0, foundIndex)
							.concat({
								id: message.id,
								content: message.content,
								user: message.user,
								role: message.role,
							})
							.concat(messages.slice(foundIndex + 1));
					});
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
								}
							: m,
					),
				);
			} else {
				setMessages(message.messages);
			}
		},
	});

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
						<div className="message-bubble">{message.content}</div>
					</div>
				))}
				<div ref={messagesEndRef} />
			</div>

			<div className="chat-input-bar">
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
						};
						setMessages((messages) => [...messages, chatMessage]);
						socket.send(
							JSON.stringify({
								type: "add",
								...chatMessage,
							} satisfies Message),
						);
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
