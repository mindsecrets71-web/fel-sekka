"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type FeedbackMessage = {
  id: string;
  type: "complaint" | "suggestion";
  message: string;
  createdAt: string;
  adminReply: string | null;
  repliedAt: string | null;
};

function isFeedbackMessage(value: unknown): value is FeedbackMessage {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    (item.type === "complaint" || item.type === "suggestion") &&
    typeof item.message === "string" &&
    typeof item.createdAt === "string" &&
    (item.adminReply === null || typeof item.adminReply === "string") &&
    (item.repliedAt === null || typeof item.repliedAt === "string")
  );
}

async function readError(response: Response, fallback = "تعذر إرسال الرسالة.") {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") {
    return body.error;
  }
  return fallback;
}

export default function FeedbackForm() {
  const [type, setType] = useState<"complaint" | "suggestion">("suggestion");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [feedback, setFeedback] = useState<FeedbackMessage[]>([]);
  const [isLoadingFeedback, setIsLoadingFeedback] = useState(true);
  const [feedbackError, setFeedbackError] = useState("");
  const feedbackRequestInFlight = useRef(false);

  const loadFeedback = useCallback(async (signal?: AbortSignal) => {
    if (feedbackRequestInFlight.current || signal?.aborted) return;
    feedbackRequestInFlight.current = true;
    try {
      const response = await fetch("/api/feedback", {
        cache: "no-store",
        signal,
      });
      if (!response.ok) {
        throw new Error(await readError(response, "تعذر تحميل رسائلك."));
      }

      const result: unknown = await response.json();
      if (
        typeof result !== "object" ||
        result === null ||
        !("feedback" in result) ||
        !Array.isArray(result.feedback) ||
        !result.feedback.every(isFeedbackMessage)
      ) {
        throw new Error("استجابة الرسائل غير صالحة.");
      }

      if (signal?.aborted) return;
      setFeedback(result.feedback);
      setFeedbackError("");
    } catch (cause) {
      if (signal?.aborted) return;
      setFeedbackError(cause instanceof Error ? cause.message : "تعذر تحميل رسائلك.");
    } finally {
      feedbackRequestInFlight.current = false;
      if (!signal?.aborted) setIsLoadingFeedback(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const initialTimeoutId = window.setTimeout(() => {
      void loadFeedback(controller.signal);
    }, 0);
    const intervalId = window.setInterval(() => {
      void loadFeedback(controller.signal);
    }, 7_000);

    return () => {
      window.clearTimeout(initialTimeoutId);
      window.clearInterval(intervalId);
      controller.abort();
    };
  }, [loadFeedback]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, message }),
      });
      if (!response.ok) throw new Error(await readError(response));
      setMessage("");
      setSuccess("وصلتنا رسالتك، شكرًا لمساعدتنا على تحسين الخدمة.");
      await loadFeedback();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر إرسال الرسالة.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 grid gap-5">
      <label className="text-sm font-bold text-slate-800">
        نوع الرسالة
        <select
          value={type}
          onChange={(event) =>
            setType(event.target.value === "complaint" ? "complaint" : "suggestion")
          }
          className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3"
        >
          <option value="suggestion">مقترح</option>
          <option value="complaint">شكوى</option>
        </select>
      </label>
      <label className="text-sm font-bold text-slate-800">
        التفاصيل
        <textarea
          required
          minLength={5}
          maxLength={2000}
          rows={6}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          className="mt-2 w-full resize-y rounded-xl border border-slate-300 p-3 leading-7"
          placeholder="اكتب رسالتك هنا..."
        />
      </label>
      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      {success ? <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{success}</p> : null}
      <button
        type="submit"
        disabled={isSubmitting || message.trim().length < 5}
        className="min-h-12 rounded-xl bg-teal-700 px-5 font-bold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
      >
        {isSubmitting ? "جارٍ الإرسال..." : "إرسال الرسالة"}
      </button>
      <section className="mt-4 border-t border-slate-200 pt-6" aria-labelledby="feedback-history-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="feedback-history-title" className="text-xl font-extrabold text-slate-900">
            رسائلي وردود الإدارة
          </h2>
          <p className="text-xs text-slate-500">تُحدّث تلقائيًا كل 7 ثوانٍ</p>
        </div>
        {feedbackError ? (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">
            {feedbackError}
          </p>
        ) : null}
        {isLoadingFeedback ? (
          <div className="mt-4 grid gap-3" aria-label="جارٍ تحميل الرسائل">
            <div className="h-32 animate-pulse rounded-2xl bg-slate-100" />
            <div className="h-32 animate-pulse rounded-2xl bg-slate-100" />
          </div>
        ) : feedback.length === 0 && !feedbackError ? (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            لم ترسل أي رسائل بعد.
          </p>
        ) : (
          <div className="mt-4 grid gap-4">
            {feedback.map((item) => (
              <article key={item.id} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-slate-900">
                    {item.type === "complaint" ? "شكوى" : "مقترح"}
                  </h3>
                  <time className="text-xs text-slate-500" dateTime={item.createdAt}>
                    {new Date(item.createdAt).toLocaleString("ar-EG")}
                  </time>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-700">
                  {item.message}
                </p>
                <div className="mt-4 rounded-xl bg-teal-50 p-4">
                  <p className="text-sm font-bold text-teal-900">رد الإدارة</p>
                  {item.adminReply ? (
                    <>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-800">
                        {item.adminReply}
                      </p>
                      {item.repliedAt ? (
                        <time
                          className="mt-2 block text-xs text-slate-500"
                          dateTime={item.repliedAt}
                        >
                          {new Date(item.repliedAt).toLocaleString("ar-EG")}
                        </time>
                      ) : null}
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-slate-600">لم يصل رد بعد.</p>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </form>
  );
}
