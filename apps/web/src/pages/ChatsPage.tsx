import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router";
import { api } from "../api";
import { useAuth } from "../auth";

type ChatSummary = { id: string; title: string | null; updatedAt: string };

export type ChatsOutletContext = { refreshChats: () => void };

export function ChatsPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [chats, setChats] = useState<ChatSummary[]>([]);

  const refreshChats = useCallback(() => {
    api<ChatSummary[]>("/chats").then(setChats);
  }, []);

  useEffect(() => {
    refreshChats();
  }, [refreshChats]);

  async function handleNewChat() {
    const chat = await api<ChatSummary>("/chats", { method: "POST" });
    setChats((current) => [chat, ...current]);
    navigate(`/chats/${chat.id}`);
  }

  return (
    <div className="chats">
      <aside>
        <button onClick={handleNewChat}>New chat</button>
        <nav>
          {chats.map((chat) => (
            <NavLink key={chat.id} to={`/chats/${chat.id}`}>
              {chat.title ?? "Untitled chat"}
            </NavLink>
          ))}
        </nav>
        <footer>
          <span>{user?.name}</span>
          <button onClick={logout}>Log out</button>
        </footer>
      </aside>
      <Outlet context={{ refreshChats } satisfies ChatsOutletContext} />
    </div>
  );
}