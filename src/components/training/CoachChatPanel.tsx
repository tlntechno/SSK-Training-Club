import { useState, type FormEvent } from "react";
import { MessageCircle, Send } from "lucide-react";
import { FormattedAiText } from "./FormattedAiText";
import type { CoachChatMessage } from "./trainingUiTypes";
import type { AiProgressState } from "./trainingUiTypes";

export function CoachChatPanel({
  messages,
  busy,
  notice,
  progress,
  title,
  subtitle,
  onAsk,
  onCancel
}: {
  messages: CoachChatMessage[];
  busy: boolean;
  notice: string | null;
  progress?: AiProgressState | null;
  title: string;
  subtitle: string;
  onAsk: (question: string) => void | Promise<void>;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState("");
  const visibleMessages = messages.slice(-6);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const question = draft.trim();
    if (!question || busy) {
      return;
    }

    setDraft("");
    void onAsk(question);
  };

  return (
    <details className="training-coach-chat" data-testid="coach-chat-panel" open={visibleMessages.length > 0 ? true : undefined}>
      <summary className="training-coach-chat__heading">
        <div>
          <span className="training-label">Coach chat</span>
          <strong>{title}</strong>
          <p>{subtitle}</p>
        </div>
        <MessageCircle size={21} />
      </summary>

      <div className="training-coach-chat__body">
        {visibleMessages.length > 0 ? (
          <div className="training-coach-chat__messages" aria-live="polite">
            {visibleMessages.map((message) => (
              <article key={message.id} data-role={message.role}>
                {message.role === "user" ? (
                  <p>{message.question}</p>
                ) : message.response ? (
                  <>
                    <p className="training-coach-chat__lead"><FormattedAiText text={message.response.whatToDoNow} /></p>
                    <div>
                      <span>Why</span>
                      {message.response.why.slice(0, 3).map((item) => <p key={item}><FormattedAiText text={item} /></p>)}
                    </div>
                    <div className="training-coach-chat__answer-grid">
                      <span><FormattedAiText text={message.response.howHard} /></span>
                      <span><FormattedAiText text={message.response.howToLog} /></span>
                    </div>
                    {message.response.whatToAvoid.length > 0 ? (
                      <div className="training-coach-chat__chips">
                        {message.response.whatToAvoid.slice(0, 4).map((item) => <span key={item}><FormattedAiText text={item} /></span>)}
                      </div>
                    ) : null}
                    {message.response.cautions.slice(0, 2).map((item) => <p key={item} className="is-warning"><FormattedAiText text={item} /></p>)}
                    {message.response.followUpQuestion ? <p><FormattedAiText text={message.response.followUpQuestion} /></p> : null}
                  </>
                ) : (
                  <p>{message.text ? <FormattedAiText text={message.text} /> : null}</p>
                )}
              </article>
            ))}
          </div>
        ) : null}

        <form className="training-coach-chat__form" onSubmit={submit}>
          <label>
            Ask coach
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="I feel tired. Should I keep going?"
              rows={2}
              aria-label="Ask coach chat"
            />
          </label>
          <button type="submit" className="training-primary-button" disabled={busy || !draft.trim()} data-testid="coach-chat-submit">
            <Send size={17} />
            {busy ? "Asking..." : "Ask"}
          </button>
        </form>
        {notice ? <p className="training-coach-chat__notice">{notice}</p> : null}
        {busy && progress ? (
          <div className="training-ai-progress" role="status">
            <div><span>{progress.stage === "queued" ? "Queued" : progress.stage === "generating" ? "Generating" : "Validating"}</span><small>{progress.elapsedSec}s</small></div>
            <progress aria-label="Coach AI request in progress" />
            {onCancel ? <button type="button" className="training-ghost-button" onClick={onCancel}>Cancel</button> : null}
          </div>
        ) : null}
      </div>
    </details>
  );
}
