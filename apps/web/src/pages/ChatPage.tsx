import { useEffect, useState, type FormEvent } from "react";
import { useOutletContext, useParams } from "react-router";
import { api } from "../api";
import type { ChatsOutletContext } from "./ChatsPage";

type ContentBlock = { type: string; text?: string };
type Message = { id: string; role: "user" | "assistant"; content: ContentBlock[] };
type ChatDetail = { id: string; title: string | null; messages: Message[] };

function textOf(message: Message) {
  return message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");
}

export function ChatPage() {
  const { id } = useParams();
  const { refreshChats } = useOutletContext<ChatsOutletContext>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    setMessages([]);
    setError(null);
    api<ChatDetail>(`/chats/${id}`).then((chat) => {
      if (!ignore) setMessages(chat.messages);
    });
    return () => {
      ignore = true;
    };
  }, [id]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const text = String(new FormData(form).get("text")).trim();
    if (!text) return;

    const draft: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: [{ type: "text", text }],
    };

    form.reset();
    setError(null);
    setPending(true);
    setMessages((current) => [...current, draft]);

    try {
      const reply = await api<Message>(`/chats/${id}/messages`, {
        method: "POST",
        body: JSON.stringify({ text }),
      });
      setMessages((current) => [...current, reply]);
      refreshChats();
    } catch {
      setMessages((current) => current.filter((message) => message.id !== draft.id));
      setError("Could not send the message. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="chat">
      <ol>
        {messages.map((message) => (
          <li key={message.id} className={message.role}>
            {textOf(message)}
          </li>
        ))}
        {pending && <li className="assistant">Thinking…</li>}
      </ol>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={handleSubmit}>
        <textarea name="text" rows={3} required disabled={pending} />
        <button disabled={pending}>Send</button>
      </form>
    </section>
  );
}