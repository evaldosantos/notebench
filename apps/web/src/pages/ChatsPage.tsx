import { useAuth } from "../auth";

export function ChatsPage() {
  const { user, logout } = useAuth();

  return (
    <main>
      <header>
        <span>{user?.name}</span>
        <button onClick={logout}>Log out</button>
      </header>
    </main>
  );
}