import mongoose from "mongoose";
import MessageLog from "../../models/MessageLog";
import { MessageLogMeta } from "../../types/admin.types";

export type SendEmailPayload = {
  to: string;
  subject: string;
  html: string;
  meta?: MessageLogMeta;
};

const persistEmailLog = async (entry: {
  recipient: string;
  subject: string;
  status: "sent" | "failed";
  providerMessageId?: string;
  providerResponse?: Record<string, unknown>;
  errorMessage?: string;
  meta?: MessageLogMeta;
}): Promise<void> => {
  if (mongoose.connection.readyState !== 1) return;
  try {
    await MessageLog.create({
      channel: "email",
      provider: "brevo",
      recipient: entry.recipient,
      subject: entry.subject,
      messageType: entry.meta?.messageType ?? "general",
      audience: entry.meta?.audience ?? "unknown",
      category: entry.meta?.category ?? "general",
      status: entry.status,
      providerMessageId: entry.providerMessageId,
      providerResponse: entry.providerResponse,
      errorMessage: entry.errorMessage,
      relatedUser: entry.meta?.relatedUser,
      sentAt: new Date(),
    });
  } catch (logError) {
    console.error("Failed to persist email message log:", logError);
  }
};

export const sendEmail = async ({
  to,
  subject,
  html,
  meta,
}: SendEmailPayload): Promise<unknown> => {
  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "api-key": process.env.BREVO_API_KEY as string,
      },
      body: JSON.stringify({
        sender: {
          name: "Troski",
          email: process.env.BREVO_SENDER_EMAIL,
        },
        to: [{ email: to }],
        subject: subject,
        htmlContent: html,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      const errorMsg = `Brevo API Error: ${JSON.stringify(errorData)}`;
      await persistEmailLog({
        recipient: to,
        subject,
        status: "failed",
        providerResponse: { status: response.status, error: errorData },
        errorMessage: errorMsg,
        meta,
      });
      throw new Error(errorMsg);
    }

    const data = await response.json();
    console.log("Email sent successfully! Message ID:", data.messageId);
    await persistEmailLog({
      recipient: to,
      subject,
      status: "sent",
      providerMessageId: data?.messageId,
      providerResponse: data?.messageId ? { messageId: data.messageId } : undefined,
      meta,
    });
    return data;
  } catch (error) {
    console.error("Email configuration exception:", error);
    if (!(error instanceof Error && error.message.startsWith("Brevo API Error:"))) {
      await persistEmailLog({
        recipient: to,
        subject,
        status: "failed",
        errorMessage: error instanceof Error ? error.message : "Email send failed",
        meta,
      });
    }
    return null;
  }
};
