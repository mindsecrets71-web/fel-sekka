"use client";

import { useState } from "react";

async function readError(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") {
    return body.error;
  }
  return "تعذر إرسال الرسالة.";
}

export default function FeedbackForm() {
  const [type, setType] = useState<"complaint" | "suggestion">("suggestion");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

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
    </form>
  );
}
