import React, { useEffect, useMemo, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000";

const DEFAULT_STREAM_URL =
  "https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=0";

async function fetchJson(url, options) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json();
}

export default function App() {
  const [streamUrl, setStreamUrl] = useState(DEFAULT_STREAM_URL);
  const [userId, setUserId] = useState(1);
  const [score, setScore] = useState(0);

  const [leaderboard, setLeaderboard] = useState([]);
  const [buttonDisabled, setButtonDisabled] = useState(false);
  const [message, setMessage] = useState("");

  const parsedUserId = useMemo(() => {
    const v = Number(userId);
    if (!Number.isFinite(v) || v < 1) return 1;
    return Math.floor(v);
  }, [userId]);

  const loadLeaderboard = async () => {
    const data = await fetchJson(`${API_BASE}/leaderboard`, { method: "GET" });
    const items = data?.items || [];
    setLeaderboard(items);

    const me = items.find((x) => x.user_id === parsedUserId);
    if (me) setScore(me.score);
  };

  useEffect(() => {
    loadLeaderboard().catch(() => {});
    const timer = setInterval(() => {
      loadLeaderboard().catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsedUserId]);

  const onFixEvent = async () => {
    if (buttonDisabled) return;
    setButtonDisabled(true);
    setMessage("Фиксируем событие...");

    const payload = {
      user_id: parsedUserId,
      timestamp: Date.now(),
    };

    try {
      const data = await fetchJson(`${API_BASE}/click`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setScore(Number(data?.user_score || 0));
      setMessage("Зафиксировано!");
    } catch (err) {
      setMessage("Ошибка. Попробуйте еще раз.");
    } finally {
      window.setTimeout(() => {
        setButtonDisabled(false);
      }, 2500);
    }
  };

  return (
    <div className="min-h-screen p-4">
      <div className="mx-auto max-w-6xl">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-semibold">Event Tracker Live</h1>
            <div className="text-sm text-gray-400">
              Клик ближе к реальному событию дает больше очков.
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="text-sm text-gray-300">
              Пользователь (id):
              <input
                className="ml-2 w-24 rounded bg-gray-800 px-2 py-1 text-sm text-gray-100 outline-none focus:ring-2 focus:ring-red-500"
                type="number"
                min={1}
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="rounded-lg border border-gray-800 bg-gray-950 p-2">
              <div className="mb-2 flex items-center justify-between gap-2">
                <input
                  className="w-full rounded bg-gray-900 px-3 py-2 text-sm text-gray-200 outline-none focus:ring-2 focus:ring-red-500"
                  value={streamUrl}
                  onChange={(e) => setStreamUrl(e.target.value)}
                  placeholder="Вставьте URL для iframe"
                />
              </div>

              <div className="aspect-video w-full overflow-hidden rounded-md bg-black">
                <iframe
                  className="h-full w-full"
                  src={streamUrl}
                  title="Live Stream"
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-1">
            <div className="rounded-lg border border-gray-800 bg-gray-950 p-4">
              <button
                type="button"
                disabled={buttonDisabled}
                onClick={onFixEvent}
                className={[
                  "relative w-full rounded-xl px-5 py-5 text-center",
                  "outline-none ring-0 transition",
                  buttonDisabled
                    ? "cursor-not-allowed bg-gray-700 text-gray-100"
                    : "bg-red-600 text-white hover:bg-red-500",
                  buttonDisabled ? "" : "animate-pulse",
                ].join(" ")}
              >
                <div className="text-2xl font-bold">HIT</div>
                <div className="mt-1 text-sm opacity-90">FIX EVENT</div>
                {message ? (
                  <div className="mt-3 text-xs font-medium text-red-50/90">
                    {message}
                  </div>
                ) : null}
              </button>

              <div className="mt-4 rounded-lg bg-gray-900 p-3">
                <div className="text-sm text-gray-400">Текущий счет</div>
                <div className="mt-1 text-3xl font-semibold">{score}</div>
                <div className="mt-1 text-xs text-gray-500">
                  Очки начисляются, если клик попал в окно +-2 секунды.
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-2 text-sm font-semibold text-gray-200">
                  Лидерборд (топ-10)
                </div>
                <div className="overflow-hidden rounded-lg border border-gray-800">
                  <table className="w-full table-fixed text-sm">
                    <thead className="bg-gray-900 text-gray-300">
                      <tr>
                        <th className="w-14 px-3 py-2 text-left">#</th>
                        <th className="px-3 py-2 text-left">Игрок</th>
                        <th className="w-24 px-3 py-2 text-right">Очки</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leaderboard.length ? (
                        leaderboard.map((item, idx) => (
                          <tr
                            key={`${item.user_id}-${idx}`}
                            className={
                              item.user_id === parsedUserId
                                ? "bg-red-950/40"
                                : "bg-gray-950"
                            }
                          >
                            <td className="px-3 py-2 text-gray-300">
                              {idx + 1}
                            </td>
                            <td className="px-3 py-2 text-gray-100">
                              {item.username}
                            </td>
                            <td className="px-3 py-2 text-right font-medium text-gray-100">
                              {item.score}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="3" className="px-3 py-4 text-gray-500">
                            Загрузка лидеров...
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="mt-2 text-xs text-gray-500">
                  Лидерборд обновляется автоматически каждые 3 секунды.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

