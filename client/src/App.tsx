import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { api, ApiError, onUnauthorized, type AuthResult, type Board, type Card, type CardStatus, type User } from "./api";

const tokenKey = "taskboard.token";
const columns: { status: CardStatus; label: string; hint: string; color: string }[] = [
  { status: "todo", label: "To do", hint: "Ready when you are", color: "lavender" },
  { status: "doing", label: "Doing", hint: "Work in progress", color: "blue" },
  { status: "done", label: "Done", hint: "Nicely finished", color: "green" },
];

function readTokenExpiration(token: string): number | null {
  try {
    const segment = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = segment.padEnd(segment.length + (4 - segment.length % 4) % 4, "=");
    const decoded = JSON.parse(atob(payload)) as { exp?: number };
    return typeof decoded.exp === "number" ? decoded.exp * 1000 : null;
  } catch {
    return null;
  }
}

function friendlyError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Something went wrong. Please try again.";
}

function App() {
  const [pathname, setPathname] = useState(window.location.pathname);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(tokenKey));
  const [user, setUser] = useState<User | null>(null);
  const [sessionLoading, setSessionLoading] = useState(Boolean(localStorage.getItem(tokenKey)));
  const [authNotice, setAuthNotice] = useState("");
  const [sessionError, setSessionError] = useState("");

  const navigate = useCallback((path: string, replace = false) => {
    if (replace) window.history.replaceState({}, "", path);
    else window.history.pushState({}, "", path);
    setPathname(path);
  }, []);

  const expireSession = useCallback(() => {
    localStorage.removeItem(tokenKey);
    setToken(null);
    setUser(null);
    setSessionLoading(false);
    setAuthNotice("Your session expired. Please sign in again.");
    navigate("/login", true);
  }, [navigate]);

  const logout = useCallback(() => {
    localStorage.removeItem(tokenKey);
    setToken(null);
    setUser(null);
    setSessionLoading(false);
    setAuthNotice("You are signed out.");
    navigate("/login", true);
  }, [navigate]);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    onUnauthorized(expireSession);
  }, [expireSession]);

  useEffect(() => {
    if (!token) {
      setSessionLoading(false);
      setUser(null);
      return;
    }
    let active = true;
    setSessionLoading(true);
    setSessionError("");
    api.me(token)
      .then(({ user: currentUser }) => {
        if (active) setUser(currentUser);
      })
      .catch((error: unknown) => {
        if (active) setSessionError(friendlyError(error));
      })
      .finally(() => {
        if (active) setSessionLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const expiration = readTokenExpiration(token);
    if (!expiration) return;
    const timer = window.setTimeout(expireSession, Math.max(0, expiration - Date.now()));
    return () => window.clearTimeout(timer);
  }, [token, expireSession]);

  useEffect(() => {
    const isAuthPath = pathname === "/login" || pathname === "/signup";
    if (token && user && isAuthPath) navigate("/", true);
    else if (!token && !isAuthPath && !sessionLoading) navigate("/login", true);
  }, [pathname, token, user, sessionLoading, navigate]);

  const acceptSession = (result: AuthResult) => {
    localStorage.setItem(tokenKey, result.token);
    setToken(result.token);
    setUser(result.user);
    setAuthNotice("");
    setSessionError("");
    navigate("/", true);
  };

  if (sessionLoading) return <LoadingScreen label="Checking your session…" />;
  if (sessionError && token) {
    return (
      <main className="session-error">
        <div className="auth-mark">T</div>
        <p className="eyebrow">Could not connect</p>
        <h1>Your workspace is out of reach.</h1>
        <p>{sessionError}</p>
        <button className="button button-primary" onClick={() => token && api.me(token).then(({ user: next }) => { setUser(next); setSessionError(""); }).catch((error: unknown) => setSessionError(friendlyError(error)))}>
          Try again
        </button>
        <button className="button button-quiet" onClick={logout}>Sign out</button>
      </main>
    );
  }

  if (!token || !user) {
    const signup = pathname === "/signup";
    return (
      <AuthScreen
        mode={signup ? "signup" : "login"}
        notice={authNotice}
        onNavigate={navigate}
        onSuccess={acceptSession}
      />
    );
  }

  return (
    <Workspace
      token={token}
      user={user}
      pathname={pathname}
      navigate={navigate}
      onLogout={logout}
    />
  );
}

function LoadingScreen({ label }: { label: string }) {
  return (
    <main className="loading-screen" role="status">
      <span className="spinner" />
      <span>{label}</span>
    </main>
  );
}

function AuthScreen({
  mode,
  notice,
  onNavigate,
  onSuccess,
}: {
  mode: "login" | "signup";
  notice: string;
  onNavigate: (path: string) => void;
  onSuccess: (result: AuthResult) => void;
}) {
  const signup = mode === "signup";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = signup ? await api.signup(email.trim(), password) : await api.login(email.trim(), password);
      onSuccess(result);
    } catch (requestError) {
      setError(friendlyError(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-story">
        <div className="brand-lockup brand-lockup-light">
          <span className="brand-symbol">T</span>
          <span>Taskboard</span>
        </div>
        <div className="story-copy">
          <p className="eyebrow eyebrow-light">A little more clarity</p>
          <h1>Good work feels lighter when it moves together.</h1>
          <p>Gather the small steps, share the view, and make steady progress as a team.</p>
        </div>
        <div className="story-footer"><span className="story-sparkle">✳</span> A calmer way to get things done</div>
      </section>
      <section className="auth-panel">
        <div className="auth-topline"><span>YOUR WORKSPACE</span><span className="online-dot" /> Private and secure</div>
        <div className="auth-card">
          <div className="auth-mark">T</div>
          <p className="eyebrow">{signup ? "START WITH A CLEAN SLATE" : "WELCOME BACK"}</p>
          <h2>{signup ? "Create your account" : "Sign in to Taskboard"}</h2>
          <p className="auth-subtitle">{signup ? "Your next good day starts with a plan." : "Pick up right where your team left off."}</p>
          {notice && <div className="notice notice-success" role="status">{notice}</div>}
          {error && <div className="notice notice-error" role="alert">{error}</div>}
          <form className="auth-form" onSubmit={submit}>
            <label htmlFor="email">Email address</label>
            <input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} />
            <div className="label-row"><label htmlFor="password">Password</label>{signup && <span>At least 8 characters</span>}</div>
            <input id="password" type="password" autoComplete={signup ? "new-password" : "current-password"} placeholder="••••••••••" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} maxLength={72} />
            <button className="button button-primary button-wide auth-submit" type="submit" disabled={busy}>
              {busy ? <><span className="spinner spinner-light" /> {signup ? "Creating account…" : "Signing in…"}</> : <>{signup ? "Create account" : "Sign in"}<span aria-hidden="true">→</span></>}
            </button>
          </form>
          <p className="auth-switch">
            {signup ? "Already have an account?" : "New to Taskboard?"}{" "}
            <button className="text-button" onClick={() => onNavigate(signup ? "/login" : "/signup")}>{signup ? "Sign in" : "Create an account"}</button>
          </p>
          <p className="auth-privacy"><span aria-hidden="true">⌑</span> Your boards are private to your account.</p>
        </div>
      </section>
    </main>
  );
}

function Workspace({
  token,
  user,
  pathname,
  navigate,
  onLogout,
}: {
  token: string;
  user: User;
  pathname: string;
  navigate: (path: string) => void;
  onLogout: () => void;
}) {
  const [boards, setBoards] = useState<Board[]>([]);
  const [boardsLoading, setBoardsLoading] = useState(true);
  const [boardsError, setBoardsError] = useState("");
  const [board, setBoard] = useState<Board | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [boardLoading, setBoardLoading] = useState(false);
  const [boardError, setBoardError] = useState("");
  const [actionError, setActionError] = useState("");
  const [boardDialog, setBoardDialog] = useState(false);
  const [cardDialog, setCardDialog] = useState<{ open: boolean; card?: Card; status?: CardStatus }>({ open: false });
  const [toast, setToast] = useState("");
  const selectedBoardId = useMemo(() => pathname.match(/^\/boards\/([^/]+)$/)?.[1] ?? null, [pathname]);

  const loadBoards = useCallback(async () => {
    setBoardsLoading(true);
    setBoardsError("");
    try {
      const result = await api.listBoards(token);
      setBoards(result.boards);
    } catch (error) {
      setBoardsError(friendlyError(error));
    } finally {
      setBoardsLoading(false);
    }
  }, [token]);

  useEffect(() => { void loadBoards(); }, [loadBoards]);

  useEffect(() => {
    if (!selectedBoardId) {
      setBoard(null);
      setCards([]);
      setBoardError("");
      return;
    }
    let active = true;
    setBoardLoading(true);
    setBoardError("");
    Promise.all([api.getBoard(token, selectedBoardId), api.listCards(token, selectedBoardId)])
      .then(([boardResult, cardResult]) => {
        if (!active) return;
        setBoard(boardResult.board);
        setCards(cardResult.cards);
      })
      .catch((error: unknown) => {
        if (active) setBoardError(friendlyError(error));
      })
      .finally(() => { if (active) setBoardLoading(false); });
    return () => { active = false; };
  }, [selectedBoardId, token]);

  const flash = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2400);
  };

  async function createBoard(title: string, description: string) {
    const result = await api.createBoard(token, title, description);
    setBoards((current) => [...current, result.board]);
    setBoardDialog(false);
    navigate(`/boards/${result.board.id}`);
    flash("Board created");
  }

  async function deleteBoard(target: Board) {
    if (!window.confirm(`Delete “${target.title}” and all of its cards? This cannot be undone.`)) return;
    setActionError("");
    try {
      await api.deleteBoard(token, target.id);
      setBoards((current) => current.filter((item) => item.id !== target.id));
      if (selectedBoardId === target.id) navigate("/");
      flash("Board deleted");
    } catch (error) {
      setActionError(friendlyError(error));
    }
  }

  async function createCard(title: string, description: string, status: CardStatus) {
    if (!selectedBoardId) return;
    const result = await api.createCard(token, selectedBoardId, title, description, status);
    setCards((current) => [...current, result.card]);
    setCardDialog({ open: false });
    flash("Card added");
  }

  async function editCard(card: Card, title: string, description: string, status: CardStatus) {
    if (!selectedBoardId) return;
    const result = await api.updateCard(token, selectedBoardId, card.id, { title, description, status });
    setCards((current) => current.map((item) => item.id === card.id ? result.card : item));
    setCardDialog({ open: false });
    flash("Card updated");
  }

  async function moveCard(card: Card, status: CardStatus) {
    if (!selectedBoardId || card.status === status) return;
    setActionError("");
    try {
      const result = await api.updateCard(token, selectedBoardId, card.id, { status });
      setCards((current) => current.map((item) => item.id === card.id ? result.card : item));
    } catch (error) {
      setActionError(friendlyError(error));
    }
  }

  async function deleteCard(card: Card) {
    if (!selectedBoardId || !window.confirm(`Delete “${card.title}”? This cannot be undone.`)) return;
    setActionError("");
    try {
      await api.deleteCard(token, selectedBoardId, card.id);
      setCards((current) => current.filter((item) => item.id !== card.id));
      flash("Card deleted");
    } catch (error) {
      setActionError(friendlyError(error));
    }
  }

  const activeBoard = boards.find((item) => item.id === selectedBoardId) ?? board;

  return (
    <div className="workspace-shell">
      <aside className="sidebar">
        <button className="brand-lockup sidebar-brand" onClick={() => navigate("/")} aria-label="Taskboard home">
          <span className="brand-symbol">T</span><span>Taskboard</span>
        </button>
        <div className="workspace-label"><span className="workspace-avatar">W</span><span><b>My workspace</b><small>Personal</small></span><span className="workspace-chevron">⌄</span></div>
        <div className="sidebar-section-heading"><span>YOUR BOARDS</span><button className="icon-button sidebar-add" title="Create a board" aria-label="Create a board" onClick={() => setBoardDialog(true)}>＋</button></div>
        <nav className="board-nav" aria-label="Boards">
          <button className={`nav-item ${!selectedBoardId ? "nav-item-active" : ""}`} onClick={() => navigate("/")}>
            <span className="nav-icon nav-grid">▦</span><span>All boards</span><span className="nav-count">{boards.length}</span>
          </button>
          {boardsLoading && <div className="sidebar-loading"><span className="spinner spinner-small" /> Loading boards</div>}
          {!boardsLoading && boards.map((item, index) => (
            <button key={item.id} className={`nav-item ${selectedBoardId === item.id ? "nav-item-active" : ""}`} onClick={() => navigate(`/boards/${item.id}`)}>
              <span className={`board-dot dot-${index % 4}`} /><span className="nav-board-title">{item.title}</span>
              {selectedBoardId === item.id && <span className="nav-active-mark">•</span>}
            </button>
          ))}
        </nav>
        <button className="sidebar-create" onClick={() => setBoardDialog(true)}><span>＋</span> Create a board</button>
        <div className="sidebar-bottom">
          <div className="sidebar-tip"><span className="tip-sparkle">✳</span><div><b>Small steps count.</b><p>Move one card forward today.</p></div></div>
          <div className="profile-row">
            <span className="profile-avatar">{user.email.slice(0, 1).toUpperCase()}</span>
            <span className="profile-email" title={user.email}>{user.email}</span>
            <button className="icon-button logout-button" aria-label="Log out" title="Log out" onClick={onLogout}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3m9-8h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5" /></svg></button>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><b>{activeBoard?.title ?? (selectedBoardId ? "Board" : "Boards")}</b></div>
          <div className="topbar-right"><span className="saved-indicator"><span /> All changes saved</span><span className="topbar-avatar">{user.email.slice(0, 1).toUpperCase()}</span></div>
        </header>

        {actionError && <div className="page-alert" role="alert"><span>{actionError}</span><button onClick={() => setActionError("")} aria-label="Dismiss error">×</button></div>}
        {toast && <div className="toast" role="status"><span>✓</span>{toast}</div>}

        {!selectedBoardId ? (
          <section className="boards-page">
            <div className="page-intro">
              <div><p className="eyebrow">YOUR SPACE, AT YOUR PACE</p><h1>Your boards<span className="title-period">.</span></h1><p className="page-subtitle">Keep the moving parts in one clear place.</p></div>
              <button className="button button-primary" onClick={() => setBoardDialog(true)}><span aria-hidden="true">＋</span> New board</button>
            </div>
            {boardsError && <div className="state-card state-error" role="alert"><span className="state-icon">!</span><div><b>We couldn't load your boards</b><p>{boardsError}</p></div><button className="button button-secondary" onClick={() => void loadBoards()}>Try again</button></div>}
            {boardsLoading ? <div className="board-grid">{[0, 1, 2].map((item) => <div key={item} className="board-skeleton"><span /><span /><span /></div>)}</div> : !boardsError && boards.length === 0 ? (
              <div className="empty-boards"><div className="empty-illustration"><div className="empty-page page-back" /><div className="empty-page page-front"><span>＋</span></div><span className="empty-star star-one">✦</span><span className="empty-star star-two">✳</span></div><p className="eyebrow">ROOM TO BEGIN</p><h2>Your first board is a blank canvas.</h2><p>Give a project a home. You can add cards and move them as things take shape.</p><button className="button button-primary" onClick={() => setBoardDialog(true)}>Create your first board <span>→</span></button></div>
            ) : !boardsError && (
              <div className="board-grid">
                {boards.map((item, index) => <article className={`board-tile tile-${index % 4}`} key={item.id}>
                  <button className="board-tile-open" onClick={() => navigate(`/boards/${item.id}`)} aria-label={`Open ${item.title}`}>
                    <span className="tile-art"><span className="tile-art-card art-card-one" /><span className="tile-art-card art-card-two" /><span className="tile-art-card art-card-three" /><span className="tile-art-sparkle">✳</span></span>
                    <span className="tile-meta"><span><b>{item.title}</b><small>Board · Created {new Date(item.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</small></span><span className="tile-arrow">↗</span></span>
                    {item.description && <span className="tile-description">{item.description}</span>}
                  </button>
                  <button className="tile-delete" title="Delete board" aria-label={`Delete ${item.title}`} onClick={() => void deleteBoard(item)}>···</button>
                </article>)}
                <button className="board-tile board-tile-new" onClick={() => setBoardDialog(true)}><span className="new-board-plus">＋</span><b>Create another board</b><span>Start a fresh space for a new project</span></button>
              </div>
            )}
          </section>
        ) : boardLoading ? <LoadingScreen label="Opening your board…" /> : boardError ? (
          <section className="board-error-state"><span className="state-icon">!</span><p className="eyebrow">BOARD UNAVAILABLE</p><h1>We couldn't open this board.</h1><p>{boardError}</p><button className="button button-secondary" onClick={() => navigate("/")}>Back to your boards</button></section>
        ) : board && (
          <section className="board-page">
            <div className="board-heading">
              <div className="board-title-line"><span className={`board-title-dot dot-${Math.abs(Number(board.id) % 4)}`} /><div><p className="eyebrow">BOARD · YOUR PRIVATE SPACE</p><h1>{board.title}<span className="title-period">.</span></h1></div></div>
              <div className="board-heading-actions"><span className="card-count"><span>▤</span>{cards.length} {cards.length === 1 ? "card" : "cards"}</span><button className="button button-secondary button-sm" onClick={() => setCardDialog({ open: true, status: "todo" })}><span>＋</span> Add a card</button><button className="icon-button board-more" title="Delete board" aria-label="Delete board" onClick={() => void deleteBoard(board)}>···</button></div>
            </div>
            {board.description && <p className="board-description">{board.description}</p>}
            {boardError && <div className="notice notice-error" role="alert">{boardError}</div>}
            <div className="kanban-board">
              {columns.map((column, columnIndex) => {
                const columnCards = cards.filter((card) => card.status === column.status);
                return <section className={`kanban-column column-${column.color}`} key={column.status} aria-labelledby={`column-${column.status}`}>
                  <header className="column-header"><div className="column-title-group"><span className="column-number">0{columnIndex + 1}</span><h2 id={`column-${column.status}`}>{column.label}</h2><span className="column-count">{columnCards.length}</span></div><button className="icon-button column-add" aria-label={`Add card to ${column.label}`} onClick={() => setCardDialog({ open: true, status: column.status })}>＋</button></header>
                  <p className="column-hint">{column.hint}</p>
                  <div className="card-stack">
                    {columnCards.map((card) => <CardTile key={card.id} card={card} onEdit={() => setCardDialog({ open: true, card })} onMove={(status) => void moveCard(card, status)} onDelete={() => void deleteCard(card)} />)}
                    {columnCards.length === 0 && <div className="column-empty"><span className={`empty-status-icon ${column.color}`}>{column.status === "todo" ? "✧" : column.status === "doing" ? "◌" : "✓"}</span><span>Nothing here yet</span></div>}
                    <button className="add-card-quiet" onClick={() => setCardDialog({ open: true, status: column.status })}><span>＋</span> Add a card</button>
                  </div>
                </section>;
              })}
            </div>
            <div className="board-footnote"><span className="footnote-sparkle">✳</span> Progress is progress, however small.</div>
          </section>
        )}
      </main>

      {boardDialog && <BoardDialog onClose={() => setBoardDialog(false)} onSave={createBoard} />}
      {cardDialog.open && <CardDialog card={cardDialog.card} initialStatus={cardDialog.status ?? "todo"} onClose={() => setCardDialog({ open: false })} onCreate={createCard} onSave={editCard} />}
    </div>
  );
}

function CardTile({ card, onEdit, onMove, onDelete }: { card: Card; onEdit: () => void; onMove: (status: CardStatus) => void; onDelete: () => void }) {
  return (
    <article className="task-card">
      <div className="task-card-top"><span className={`task-marker marker-${card.status}`}><span /></span><button className="card-more" aria-label={`More actions for ${card.title}`} onClick={onEdit}>···</button></div>
      <button className="task-card-title" onClick={onEdit}>{card.title}</button>
      {card.description && <p className="task-card-description">{card.description}</p>}
      <div className="task-card-footer"><span className="version-chip">v{card.version}</span><span className="task-card-spacer" /><label className="move-label" htmlFor={`move-${card.id}`}>Move to</label><select id={`move-${card.id}`} value={card.status} onChange={(event) => onMove(event.target.value as CardStatus)} aria-label={`Move ${card.title}`}>
        {columns.map((column) => <option key={column.status} value={column.status}>{column.label}</option>)}
      </select><button className="card-delete" aria-label={`Delete ${card.title}`} title="Delete card" onClick={onDelete}>×</button></div>
    </article>
  );
}

function Modal({ title, eyebrow, children, onClose, className = "" }: { title: string; eyebrow: string; children: ReactNode; onClose: () => void; className?: string }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className={`modal-card ${className}`} role="dialog" aria-modal="true" aria-labelledby="modal-title"><button className="modal-close" onClick={onClose} aria-label="Close dialog">×</button><p className="eyebrow">{eyebrow}</p><h2 id="modal-title">{title}</h2>{children}</section></div>;
}

function BoardDialog({ onClose, onSave }: { onClose: () => void; onSave: (title: string, description: string) => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try { await onSave(title.trim(), description.trim()); } catch (requestError) { setError(friendlyError(requestError)); } finally { setBusy(false); }
  };
  return <Modal title="Give it a home." eyebrow="A NEW BOARD" onClose={onClose}>
    <p className="modal-description">Start with a name. You can figure out the rest as you go.</p>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    <form className="dialog-form" onSubmit={save}><label htmlFor="board-title">Board name</label><input id="board-title" autoFocus maxLength={120} placeholder="e.g. Spring launch" value={title} onChange={(event) => setTitle(event.target.value)} required /><label htmlFor="board-description">A short note <span className="optional-label">optional</span></label><textarea id="board-description" rows={3} maxLength={5000} placeholder="What are you working towards?" value={description} onChange={(event) => setDescription(event.target.value)} /><div className="dialog-actions"><button type="button" className="button button-quiet" onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? "Creating…" : "Create board"}<span>→</span></button></div></form>
  </Modal>;
}

function CardDialog({ card, initialStatus, onClose, onCreate, onSave }: { card?: Card; initialStatus: CardStatus; onClose: () => void; onCreate: (title: string, description: string, status: CardStatus) => Promise<void>; onSave: (card: Card, title: string, description: string, status: CardStatus) => Promise<void> }) {
  const [title, setTitle] = useState(card?.title ?? "");
  const [description, setDescription] = useState(card?.description ?? "");
  const [status, setStatus] = useState<CardStatus>(card?.status ?? initialStatus);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (card) await onSave(card, title.trim(), description.trim(), status);
      else await onCreate(title.trim(), description.trim(), status);
    } catch (requestError) { setError(friendlyError(requestError)); } finally { setBusy(false); }
  };
  return <Modal title={card ? "Make a little edit." : "Add a new card."} eyebrow={card ? "EDIT CARD" : "A NEW CARD"} onClose={onClose} className="card-modal">
    <p className="modal-description">Keep it clear and small enough to move forward.</p>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    <form className="dialog-form" onSubmit={save}><label htmlFor="card-title">Card title</label><input id="card-title" autoFocus maxLength={200} placeholder="What needs doing?" value={title} onChange={(event) => setTitle(event.target.value)} required /><label htmlFor="card-description">Details <span className="optional-label">optional</span></label><textarea id="card-description" rows={4} maxLength={5000} placeholder="Add a few helpful details…" value={description} onChange={(event) => setDescription(event.target.value)} /><label htmlFor="card-status">Status</label><select id="card-status" className="form-select" value={status} onChange={(event) => setStatus(event.target.value as CardStatus)}>{columns.map((column) => <option key={column.status} value={column.status}>{column.label}</option>)}</select><div className="dialog-actions"><button type="button" className="button button-quiet" onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? "Saving…" : card ? "Save changes" : "Add card"}<span>→</span></button></div></form>
  </Modal>;
}

export default App;
