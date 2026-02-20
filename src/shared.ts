export type ChatMessage = {
	id: string;
	content: string;
	user: string;
	role: "user" | "assistant";
	kind?: "text" | "file";
	fileName?: string;
	fileType?: string;
};

export type Message =
	| {
			type: "add";
			id: string;
			content: string;
			user: string;
			role: "user" | "assistant";
			kind?: "text" | "file";
			fileName?: string;
			fileType?: string;
	  }
	| {
			type: "update";
			id: string;
			content: string;
			user: string;
			role: "user" | "assistant";
			kind?: "text" | "file";
			fileName?: string;
			fileType?: string;
	  }
	| {
			type: "all";
			messages: ChatMessage[];
	  }
	| {
			type: "seen";
			messageId: string;
			user: string;
	  };

export const names = [
	"Alice",
	"Bob",
	"Charlie",
	"David",
	"Eve",
	"Frank",
	"Grace",
	"Heidi",
	"Ivan",
	"Judy",
	"Kevin",
	"Linda",
	"Mallory",
	"Nancy",
	"Oscar",
	"Peggy",
	"Quentin",
	"Randy",
	"Steve",
	"Trent",
	"Ursula",
	"Victor",
	"Walter",
	"Xavier",
	"Yvonne",
	"Zoe",
];
