"use client";

import { useState } from "react";
import PeopleList from "./_components/PeopleList";
import ChatSection from "./_components/ChatSection";
import { Card } from "@/shared/components/ui/card";
import LabelShadcn from "@/shared/components/ui/LabelShadcn";

export default function InstagramPage() {
  const [selectedConversation, setSelectedConversation] = useState<{ conversationUuid?: string; userId?: string }>({});
  const hasSelectedConversation = Boolean(selectedConversation.userId || selectedConversation.conversationUuid);

  return (
    <Card className="mx-0 mb-[4.5rem] flex h-[calc(100dvh-7rem)] min-h-0 overflow-hidden rounded-none sm:mx-3 sm:rounded-lg lg:mx-6 xl:mx-14 xl:mb-0 xl:h-[calc(100vh-2.5rem)] 2xl:mx-20">
      {/* Sidebar with people list */}
      <div
        className={`${hasSelectedConversation ? "hidden lg:block" : "block"} h-full w-full shrink-0 border-r border-gray-200 dark:border-gray-800 lg:w-80 xl:w-72 2xl:w-80`}
      >
        <PeopleList
          onSelectUser={(conversationUuid, userId) => setSelectedConversation({ conversationUuid, userId })}
          selectedConversation={selectedConversation}
        />
      </div>

      {/* Main chat area */}
      <div className={`${hasSelectedConversation ? "block" : "hidden lg:block"} min-w-0 flex-1`}>
        {hasSelectedConversation ? (
          <ChatSection
            receiverUuid={selectedConversation.userId}
            conversationUuid={selectedConversation.conversationUuid}
            onBack={() => setSelectedConversation({})}
          />
        ) : (
          <div className="flex h-full items-center justify-center ">
            <LabelShadcn
              text="message:title.select-conversation"
              translate
              className="text-gray-500 dark:text-gray-400"
            />
          </div>
        )}
      </div>
    </Card>
  );
}
