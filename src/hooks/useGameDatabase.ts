import { formatGameToDatabase } from "@/lib/chess";
import { GameEval } from "@/types/eval";
import { Game } from "@/types/game";
import { Chess } from "chess.js";
import { openDB, DBSchema, IDBPDatabase } from "idb";
import { atom, useAtom } from "jotai";
import { useRouter } from "next/router";
import { useCallback, useEffect, useState } from "react";

interface GameDatabaseSchema extends DBSchema {
  games: {
    value: Game;
    key: number;
  };
}

const gamesAtom = atom<Game[]>([]);
const fetchGamesAtom = atom<boolean>(false);

export const useGameDatabase = (shouldFetchGames?: boolean) => {
  const [db, setDb] = useState<IDBPDatabase<GameDatabaseSchema> | null>(null);
  const [games, setGames] = useAtom(gamesAtom);
  const [fetchGames, setFetchGames] = useAtom(fetchGamesAtom);
  const [gameFromUrl, setGameFromUrl] = useState<Game | undefined>(undefined);
  // The games list has been read at least once (so "no games" is real).
  const [gamesLoaded, setGamesLoaded] = useState(false);

  useEffect(() => {
    if (shouldFetchGames !== undefined) {
      setFetchGames(shouldFetchGames);
    }
  }, [shouldFetchGames, setFetchGames]);

  useEffect(() => {
    let opened: IDBPDatabase<GameDatabaseSchema> | null = null;
    let gone = false;
    const initDatabase = async () => {
      const db = await openDB<GameDatabaseSchema>("games", 1, {
        upgrade(db) {
          db.createObjectStore("games", { keyPath: "id", autoIncrement: true });
        },
        // Another tab (or another page in this one) is deleting the
        // database: let go of it, or the delete would wait for this page.
        blocking() {
          opened?.close();
          setDb(null);
        },
      });
      if (gone) return db.close();
      opened = db;
      setDb(db);
    };

    // Storage blocked: no saved games, and the page says it has none.
    initDatabase().catch(() => setGamesLoaded(true));
    // Leaving the page closes its connection.
    return () => {
      gone = true;
      opened?.close();
    };
  }, []);

  const loadGames = useCallback(async () => {
    if (db && fetchGames) {
      const games = await db.getAll("games");
      setGames(games);
      setGamesLoaded(true);
    }
  }, [db, fetchGames, setGames]);

  useEffect(() => {
    loadGames();
  }, [loadGames]);

  const addGame = useCallback(
    async (game: Chess) => {
      if (!db) throw new Error("Database not initialized");

      const gameToAdd = formatGameToDatabase(game);
      const gameId = await db.add("games", gameToAdd as Game);

      loadGames();

      return gameId;
    },
    [db, loadGames]
  );

  const setGameEval = useCallback(
    async (gameId: number, evaluation: GameEval) => {
      if (!db) throw new Error("Database not initialized");

      const game = await db.get("games", gameId);
      if (!game) throw new Error("Game not found");

      await db.put("games", { ...game, eval: evaluation });

      loadGames();
    },
    [db, loadGames]
  );

  const getGame = useCallback(
    async (gameId: number) => {
      if (!db) return undefined;

      return db.get("games", gameId);
    },
    [db]
  );

  const deleteGame = useCallback(
    async (gameId: number) => {
      if (!db) throw new Error("Database not initialized");

      await db.delete("games", gameId);

      loadGames();
    },
    [db, loadGames]
  );

  const router = useRouter();
  const { gameId } = router.query;

  // A saved-game link whose game was deleted: known once the database is
  // open and has nothing under that id.
  const [gameFromUrlMissing, setGameFromUrlMissing] = useState(false);

  useEffect(() => {
    switch (typeof gameId) {
      case "string":
        if (!db) return;
        // Ids are whole numbers from 1; anything else is a broken link.
        getGame(/^\d+$/.test(gameId) ? Number(gameId) : 0).then((game) => {
          setGameFromUrl(game);
          setGameFromUrlMissing(!game);
        });
        break;
      default:
        setGameFromUrl(undefined);
        setGameFromUrlMissing(false);
    }
  }, [gameId, setGameFromUrl, getGame, db]);

  const isReady = db !== null;

  return {
    addGame,
    setGameEval,
    getGame,
    deleteGame,
    games,
    isReady,
    gamesLoaded,
    gameFromUrl,
    gameFromUrlMissing,
  };
};
