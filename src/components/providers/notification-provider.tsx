"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { io, Socket } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { getAuthToken } from "@/lib/auth";
import { actionLabel } from "@/lib/notification-intelligence";
import { PRODUCT_REG_KEYS } from "@/hooks/product-registration";

export interface Notification {
  id: number;
  type: string;
  title: string;
  message: string;
  module: string | null;
  actionUrl: string | null;
  read: boolean;
  createdAt: string;
}

interface SocketContextValue {
  connected: boolean;
  unreadCount: number;
  notifications: Notification[];
  markRead: (id: number) => void;
  markAllRead: () => void;
}

const SocketContext = createContext<SocketContextValue>({
  connected: false,
  unreadCount: 0,
  notifications: [],
  markRead: () => {},
  markAllRead: () => {},
});

export function useNotifications() {
  return useContext(SocketContext);
}

function apiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8081";
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const loadRest = useCallback(() => {
    api
      .get<Notification[]>("/api/notifications", { params: { limit: 50 } })
      .then((res) => {
        setNotifications(res.data);
        setUnreadCount(res.data.filter((n) => !n.read).length);
      })
      .catch(() => {});

    api
      .get<{ count: number }>("/api/notifications/count")
      .then((res) => setUnreadCount(res.data.count))
      .catch(() => {});
  }, []);

  const connectSocket = useCallback(
    (token: string) => {
      socketRef.current?.disconnect();

      const socket = io(`${apiBase()}/notifications`, {
        auth: { token },
        transports: ["websocket", "polling"],
        autoConnect: true,
      });

      socketRef.current = socket;

      socket.on("connect", () => {
        setConnected(true);
        loadRest();
      });
      socket.on("disconnect", () => setConnected(false));

      socket.on("notification", (notification: Notification) => {
        setNotifications((prev) => [notification, ...prev].slice(0, 50));
        setUnreadCount((prev) => prev + 1);
        if (notification.module === "product-registration") {
          void queryClient.invalidateQueries({ queryKey: PRODUCT_REG_KEYS.all });
        }
        toast(notification.title, {
          description: notification.message,
          action: notification.actionUrl
            ? {
                label: actionLabel(notification.actionUrl),
                onClick: () => {
                  window.location.assign(notification.actionUrl!);
                },
              }
            : undefined,
        });
      });

      socket.on("product_registration_updated", () => {
        void queryClient.invalidateQueries({ queryKey: PRODUCT_REG_KEYS.all });
      });

      socket.on("unread_count", (data: { count: number }) => {
        setUnreadCount(data.count);
      });
    },
    [loadRest, queryClient],
  );

  useEffect(() => {
    const boot = () => {
      const token = getAuthToken();
      if (!token) {
        socketRef.current?.disconnect();
        socketRef.current = null;
        setConnected(false);
        return;
      }
      loadRest();
      connectSocket(token);
    };

    boot();

    // Login/logout in this tab updates localStorage without a storage event.
    const onAuthChanged = () => boot();
    window.addEventListener("santrack-auth-changed", onAuthChanged);
    window.addEventListener("storage", (event) => {
      if (event.key === "auth_token") onAuthChanged();
    });

    return () => {
      window.removeEventListener("santrack-auth-changed", onAuthChanged);
      socketRef.current?.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [connectSocket, loadRest]);

  const markRead = useCallback((id: number) => {
    socketRef.current?.emit("mark_read", { notificationId: id });
    api.patch(`/api/notifications/${id}/read`).catch(() => {});
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
  }, []);

  const markAllRead = useCallback(() => {
    socketRef.current?.emit("mark_all_read");
    api.patch("/api/notifications/read-all").catch(() => {});
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
  }, []);

  return (
    <SocketContext.Provider
      value={{
        connected,
        unreadCount,
        notifications,
        markRead,
        markAllRead,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}
