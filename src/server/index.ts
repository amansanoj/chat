import {
	type Connection,
	Server,
	type WSMessage,
	routePartykitRequest,
} from "partyserver";

import type { ChatMessage, Message } from "../shared";

export class Chat extends Server<Env> {
	static options = { hibernate: true };

	messages = [] as ChatMessage[];

	broadcastMessage(message: Message, exclude?: string[]) {
		this.broadcast(JSON.stringify(message), exclude);
	}

	onStart() {
		// this is where you can initialize things that need to be done before the server starts
		// for example, load previous messages from a database or a service

		// create the messages table if it doesn't exist
		this.ctx.storage.sql.exec(
			`CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, user TEXT, role TEXT, content TEXT, kind TEXT, file_name TEXT, file_type TEXT)`,
		);

		// migrate existing tables that may lack the new columns
		try { this.ctx.storage.sql.exec(`ALTER TABLE messages ADD COLUMN kind TEXT`); } catch {}
		try { this.ctx.storage.sql.exec(`ALTER TABLE messages ADD COLUMN file_name TEXT`); } catch {}
		try { this.ctx.storage.sql.exec(`ALTER TABLE messages ADD COLUMN file_type TEXT`); } catch {}

		// load the messages from the database
		this.messages = (this.ctx.storage.sql
			.exec(`SELECT * FROM messages`)
			.toArray() as Array<{
				id: string; user: string; role: string; content: string;
				kind: string | null; file_name: string | null; file_type: string | null;
			}>).map((r) => ({
				id: r.id,
				user: r.user,
				role: r.role as ChatMessage["role"],
				content: r.content,
				...(r.kind ? { kind: r.kind as ChatMessage["kind"] } : {}),
				...(r.file_name ? { fileName: r.file_name } : {}),
				...(r.file_type ? { fileType: r.file_type } : {}),
			}));
	}

	onConnect(connection: Connection) {
		connection.send(
			JSON.stringify({
				type: "all",
				messages: this.messages,
			} satisfies Message),
		);
	}

	saveMessage(message: ChatMessage) {
		// check if the message already exists
		const existingMessage = this.messages.find((m) => m.id === message.id);
		if (existingMessage) {
			this.messages = this.messages.map((m) =>
				m.id === message.id ? message : m,
			);
		} else {
			this.messages.push(message);
		}

		// Use parameterized ? bindings — never interpolate content into SQL.
		// This avoids SQLITE_TOOBIG when content is a large base64 data URL.
		this.ctx.storage.sql.exec(
			`INSERT INTO messages (id, user, role, content, kind, file_name, file_type)
			 VALUES (?, ?, ?, ?, ?, ?, ?)
			 ON CONFLICT (id) DO UPDATE SET
			   content   = excluded.content,
			   kind      = excluded.kind,
			   file_name = excluded.file_name,
			   file_type = excluded.file_type`,
			message.id,
			message.user,
			message.role,
			message.content,
			message.kind ?? null,
			message.fileName ?? null,
			message.fileType ?? null,
		);
	}

	onMessage(connection: Connection, message: WSMessage) {
		const parsed = JSON.parse(message as string) as Message;

		if (parsed.type === "seen") {
			// broadcast to everyone except the sender — no persistence needed
			this.broadcast(message, [connection.id]);
			return;
		}

		// broadcast the raw message to everyone else
		this.broadcast(message);

		// update our local messages store
		if (parsed.type === "add" || parsed.type === "update") {
			this.saveMessage(parsed);
		}
	}
}

export default {
	async fetch(request, env) {
		return (
			(await routePartykitRequest(request, { ...env })) ||
			env.ASSETS.fetch(request)
		);
	},
} satisfies ExportedHandler<Env>;
