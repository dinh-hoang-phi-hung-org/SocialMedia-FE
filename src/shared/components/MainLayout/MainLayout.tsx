"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { LanguageProvider } from "@/shared/hooks/useLanguage";
import { MainLayoutProps } from "@/shared/types/components-type/main-layout-type";
import Sidebar from "../BaseLayouts/Sidebar/Sidebar";
import { authProvider } from "@/shared/utils/middleware/auth-provider";
import { toast } from "@/shared/components/ui/toast";
import { useSocket } from "@/shared/hooks/use-socket";
import { TypeTransfer } from "@/shared/constants/type-transfer";
import { store } from "@/shared/redux/store";
import { Provider } from "react-redux";
import { setAvatar } from "@/shared/redux/slices/avatarSlice";
import Search from "../BaseLayouts/Search/Search";
import Loading from "../BaseLayouts/Loading/Loading";
import Notification from "../BaseLayouts/Notification/Notification";
import { TNotification } from "@/shared/types/common-type/notification-type";
import { Phone, PhoneOff } from "lucide-react";
import { TConversation } from "@/shared/types/common-type/conversation-type";
import { useTranslation } from "react-i18next";

export const SIDEBAR_STATE_KEY = "sidebar_expanded";

interface SidebarStateContextType {
  expanded: boolean;
  setExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  isSearchActive: boolean;
  setIsSearchActive: React.Dispatch<React.SetStateAction<boolean>>;
  isNotificationActive: boolean;
  setIsNotificationActive: React.Dispatch<React.SetStateAction<boolean>>;
  notifications: TNotification[];
  setNotifications: React.Dispatch<React.SetStateAction<TNotification[]>>;
  addNotification: (notification: TNotification) => void;
  unreadCount: number;
  markAsRead: (notificationUuid: string) => void;
}

const SidebarStateContext = React.createContext<SidebarStateContextType | undefined>(undefined);

type IncomingCall = {
  conversationUuid: string;
  roomName: string;
  callType: "voice" | "video";
  callerUuid: string;
  callerName?: string;
  conversationTitle?: string;
  isGroupCall?: boolean;
  callerAvatarUrl?: string;
};

export const useSidebarState = (): SidebarStateContextType => {
  const context = React.useContext(SidebarStateContext);
  if (context === undefined) {
    throw new Error("useSidebarState must be used within a SidebarStateProvider");
  }
  return context;
};

const MainLayoutWrapper = ({ children }: MainLayoutProps) => {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(() => {
    if (typeof window !== "undefined") {
      const savedState = localStorage.getItem(SIDEBAR_STATE_KEY);
      return savedState === null ? true : savedState === "true";
    }
    return true;
  });

  const [isSearchActive, setIsSearchActive] = useState(false);
  const [isNotificationActive, setIsNotificationActive] = useState(false);
  const [notifications, setNotifications] = useState<TNotification[]>([]);
  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);
  const { socket, isConnected } = useSocket();

  const unreadCount = notifications.filter((notification) => !notification.isRead).length;

  const addNotification = useCallback((notification: TNotification) => {
    setNotifications((prev) => {
      const exists = prev.some((n) => n.uuid === notification.uuid);
      if (exists) {
        return prev;
      }
      return [notification, ...prev];
    });
  }, []);

  const markAsRead = useCallback((notificationUuid: string) => {
    setNotifications((prev) =>
      prev.map((notification) =>
        notification.uuid === notificationUuid ? { ...notification, isRead: true } : notification,
      ),
    );
  }, []);

  useEffect(() => {
    if (isSearchActive && expanded) {
      setExpanded(false);
    }
  }, [isSearchActive]);

  useEffect(() => {
    if (isNotificationActive && expanded) {
      setExpanded(false);
    }
  }, [isNotificationActive]);

  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const response = await TypeTransfer["Notification"]?.otherAPIs?.getNotifications({
          page: 1,
          limit: 50,
        });
        if (response?.success) {
          setNotifications(response?.payload.data || []);
        }
      } catch (error) {
        console.error("Error fetching notifications:", error);
      }
    };
    fetchNotifications();
  }, []);

  useEffect(() => {
    if (socket && isConnected) {
      const userUuid = authProvider.getUserUuid();
      const joinedConversationRooms = new Set<string>();

      if (userUuid) {
        socket.emit("authenticate", userUuid);
        socket.emit("joinNotifications", userUuid);

        const joinConversationRooms = async () => {
          try {
            const response = await TypeTransfer["Message"]?.otherAPIs?.getConversations({
              page: 1,
              limit: 100,
            });

            response?.payload?.data?.forEach((conversation: TConversation) => {
              if (conversation.conversationUuid) {
                joinedConversationRooms.add(conversation.conversationUuid);
                socket.emit("joinRoom", { conversationId: conversation.conversationUuid });
              }
            });
          } catch (error) {
            console.error("Error joining conversation rooms:", error);
          }
        };

        joinConversationRooms();
      } else {
        toast.error({
          title: "common:notification.error",
          description: "common:message.no-user-uuid",
        });
      }

      socket.on("newNotification", (notification: TNotification) => {
        toast.success({
          title: "notification:message.new-notification",
          description: `${notification.userRelated?.username} ${notification.content}`,
        });

        addNotification(notification);
      });

      socket.on("call:incoming", (call: IncomingCall) => {
        if (call.callerUuid === authProvider.getUserUuid()) {
          return;
        }
        setIncomingCall(call);
      });

      socket.on("call:declined", (data: { declinedByName?: string; isGroupCall?: boolean }) => {
        if (data.isGroupCall) return;
        toast.info({
          title: t("message:call.declined-title"),
          description: t("message:call.declined-description", {
            name: data.declinedByName || t("message:call.recipient"),
          }),
        });
      });

      socket.on("call:ended", () => {
        setIncomingCall(null);
      });

      socket.on("call:missed", () => {
        setIncomingCall(null);
      });

      socket.on("notification", (data) => {
        toast.success({
          title: "notification:message.new-notification",
          description: data.message,
        });
      });

      socket.on("removedFromGroup", (data) => {
        toast.error({
          title: "common:notification.error",
          description: data.message || "message:group.removed-from-group",
        });

        setTimeout(() => {
          window.location.reload();
        }, 2000);
      });

      socket.on("connect", () => {
      });

      socket.on("disconnect", () => {
      });

      socket.on("authenticate", () => {
      });

      socket.on("joinNotifications", () => {
      });

      return () => {
        if (userUuid) {
          socket.emit("leaveNotifications", userUuid);
        }
        joinedConversationRooms.forEach((conversationUuid) => {
          socket.emit("leaveRoom", { conversationId: conversationUuid });
        });
        socket.off("notification");
        socket.off("newNotification");
        socket.off("call:incoming");
        socket.off("call:declined");
        socket.off("call:ended");
        socket.off("call:missed");
        socket.off("testEvent");
        socket.off("removedFromGroup");
        socket.off("connect");
        socket.off("disconnect");
        socket.off("authenticate");
        socket.off("joinNotifications");
      };
    }
  }, [socket, isConnected, addNotification, t]);

  const acceptIncomingCall = () => {
    if (!incomingCall) return;

    if (socket) {
      socket.emit("call:accept", {
        conversationUuid: incomingCall.conversationUuid,
        roomName: incomingCall.roomName,
        acceptedByUuid: authProvider.getUserUuid(),
        acceptedByName: authProvider.getUsername() || t("message:call.unknown-user"),
        isGroupCall: incomingCall.isGroupCall,
      });
    }

    const query = new URLSearchParams({
      role: "receiver",
      mode: incomingCall.callType,
      group: String(Boolean(incomingCall.isGroupCall)),
      name: incomingCall.callerName || t("message:call.title"),
      avatar: incomingCall.callerAvatarUrl || "",
    });
    const callUrl = `/call/${encodeURIComponent(incomingCall.roomName || incomingCall.conversationUuid)}?${query.toString()}`;
    window.open(callUrl, "_blank", "noopener,noreferrer");
    setIncomingCall(null);
  };

  const declineIncomingCall = () => {
    if (!incomingCall || !socket) return;

    socket.emit("call:decline", {
      conversationUuid: incomingCall.conversationUuid,
      roomName: incomingCall.roomName,
      declinedByUuid: authProvider.getUserUuid(),
      declinedByName: authProvider.getUsername() || t("message:call.unknown-user"),
      isGroupCall: incomingCall.isGroupCall,
    });
    setIncomingCall(null);
  };

  return (
    <div className="relative min-h-screen w-full bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50">
      <div className="flex flex-col min-h-screen relative z-10">
        <SidebarStateContext.Provider
          value={{
            expanded,
            setExpanded,
            isSearchActive,
            setIsSearchActive,
            isNotificationActive,
            setIsNotificationActive,
            notifications,
            setNotifications,
            addNotification,
            unreadCount,
            markAsRead,
          }}
        >
          <LanguageProvider>
            <Sidebar />

            <div
              className={`fixed top-0 left-0 h-screen bg-white border-r border-gray-200 transition-all duration-300 ease-in-out overflow-hidden
                ${isSearchActive || isNotificationActive
                  ? "xl:w-[18rem] md:w-[16rem] xl:translate-x-[4.5rem] opacity-100 z-[9]"
                  : "w-0 translate-x-0 opacity-0 -z-[1]"
                }
              `}
            >
              {isSearchActive && <Search />}
              {isNotificationActive && <Notification />}
            </div>

            <div
              className={`py-5 transition-all duration-300 ease-in-out ${expanded
                ? "xl:ml-64" // 16rem (SIDEBAR_WIDTH_EXPANDED)
                : isSearchActive || isNotificationActive
                  ? "xl:ml-[22.5rem] md:ml-[16rem]" // 4.5rem + 20rem (SIDEBAR_WIDTH_COLLAPSED + SEARCH_PANEL_WIDTH)
                  : "xl:ml-[4.5rem]" // 4.5rem (exact SIDEBAR_WIDTH_COLLAPSED)
                }`}
            >
              {children}
            </div>
          </LanguageProvider>
        </SidebarStateContext.Provider>
      </div>
      {incomingCall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-purple text-white">
                <Phone className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-gray-900">
                  {incomingCall.callerName || t("message:call.unknown-user")}
                </p>
                <p className="truncate text-sm text-gray-500">
                  {incomingCall.callType === "video"
                    ? t("message:call.video-call")
                    : t("message:call.voice-call")}
                  {incomingCall.conversationTitle ? ` - ${incomingCall.conversationTitle}` : ""}
                </p>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={declineIncomingCall}
                className="flex h-10 flex-1 items-center justify-center gap-2 rounded-md bg-red-500 text-sm font-medium text-white transition-colors hover:bg-red-600"
              >
                <PhoneOff className="h-4 w-4" />
                {t("message:call.decline")}
              </button>
              <button
                onClick={acceptIncomingCall}
                className="flex h-10 flex-1 items-center justify-center gap-2 rounded-md bg-emerald-500 text-sm font-medium text-white transition-colors hover:bg-emerald-600"
              >
                <Phone className="h-4 w-4" />
                {t("message:call.accept")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const MainLayout = (props: MainLayoutProps) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const router = useRouter();

  const checkAuthRedirect = async (): Promise<boolean> => {
    const redirectPath = await authProvider.checkUser();
    if (redirectPath.path && redirectPath.path !== "/" && redirectPath.path !== "") {
      toast.error({
        title: "common:text.error",
        description: redirectPath.message,
      });
      router.push(redirectPath.path);
      return false;
    } else {
      setIsAuthenticated(true);
      const me = await TypeTransfer["User"]?.otherAPIs?.getMe();
      if (me?.payload?.profilePictureUrl) {
        store.dispatch(setAvatar(me.payload.profilePictureUrl));
      }
      return true;
    }
  };

  const checkInitialState = async () => {
    const authRedirect = await checkAuthRedirect();
    if (authRedirect) {
      setTimeout(() => {
        setIsAuthenticated(true);
      }, 1000);
    }
  };

  useEffect(() => {
    checkInitialState();
    // eslint-disable-next-line
  }, []);

  return (
    <>
      {isAuthenticated ? (
        <Provider store={store}>
          <MainLayoutWrapper {...props} />
        </Provider>
      ) : (
        <Loading />
      )}
    </>
  );
};

export default MainLayout;
