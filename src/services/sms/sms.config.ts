import mongoose from "mongoose";
import MessageLog from "../../models/MessageLog";
import { MessageLogMeta } from "../../types/admin.types";

export type SendSmsPayload = {
  recipients: string[];
  message: string;
  meta?: MessageLogMeta;
};

const persistSmsLogs = async (entry: {
  recipients: string[];
  status: "sent" | "failed";
  providerResponse?: Record<string, unknown>;
  errorMessage?: string;
  meta?: MessageLogMeta;
}): Promise<void> => {
  if (mongoose.connection.readyState !== 1 || !entry.recipients.length) return;
  try {
    await MessageLog.insertMany(
      entry.recipients.map((recipient) => ({
        channel: "sms",
        provider: "arkesel",
        recipient,
        messageType: entry.meta?.messageType ?? "general",
        audience: entry.meta?.audience ?? "unknown",
        category: entry.meta?.category ?? "general",
        status: entry.status,
        providerResponse: entry.providerResponse,
        errorMessage: entry.errorMessage,
        relatedUser: entry.meta?.relatedUser,
        sentAt: new Date(),
      })),
    );
  } catch (logError) {
    console.error("Failed to persist SMS message log:", logError);
  }
};

export const sendSms = async ({
  recipients,
  message,
  meta,
}: SendSmsPayload): Promise<unknown> => {
  try {
    const response = await fetch("https://sms.arkesel.com/api/v2/sms/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "api-key": process.env.ARKESEL_API_KEY as string,
      },
      body: JSON.stringify({
        sender: "Troski",
        message: message,
        recipients: recipients,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      const errorMsg = `Arkesel API Error: ${JSON.stringify(errorData)}`;
      await persistSmsLogs({
        recipients,
        status: "failed",
        providerResponse: { status: response.status, error: errorData },
        errorMessage: errorMsg,
        meta,
      });
      throw new Error(errorMsg);
    }

    const data = await response.json();
    console.log("SMS sent successfully!", data);
    await persistSmsLogs({
      recipients,
      status: "sent",
      providerResponse: { status: data?.status },
      meta,
    });
    return data;
  } catch (error) {
    console.error("SMS configuration exception:", error);
    if (!(error instanceof Error && error.message.startsWith("Arkesel API Error:"))) {
      await persistSmsLogs({
        recipients,
        status: "failed",
        errorMessage: error instanceof Error ? error.message : "SMS send failed",
        meta,
      });
    }
    return null;
  }
};
