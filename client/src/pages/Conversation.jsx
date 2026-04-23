import { api } from "../api";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useParams, Link, useNavigate } from "react-router-dom";
import Modal from "../components/Modal";
import { useToast } from "../components/Toast";
import { formatDateMDY, formatTimeRange12 } from "../utils/time";
import { IconCalendar, IconClock, IconPin, IconSwipe } from "../components/InlineIcons";
export default function Conversation() {
  const { user: currentUser } = useAuth();
  const { channelId } = useParams();
  const navigate = useNavigate();
  const showToast = useToast();
  const [messages, setMessages] = useState([]);
  const [channel, setChannel] = useState(null);
  const [transaction, setTransaction] = useState(null);
  const [content, setContent] = useState("");
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [accepting, setAccepting] = useState(false);
  const [modal, setModal] = useState(null);
  const [acceptArmed, setAcceptArmed] = useState(false);
  const [canRateTxn, setCanRateTxn] = useState(false);
  const [hasRatedTxn, setHasRatedTxn] = useState(false);
  const [notifyingHere, setNotifyingHere] = useState(false);
  const [didNotifyHere, setDidNotifyHere] = useState(false);
  const messagesContainerRef = useRef(null);
  const didInitialScrollRef = useRef(false);
  const isNearBottomRef = useRef(true);

  const canAcceptOffer =
    !!transaction &&
    transaction.status === "pending" &&
    transaction.type === "negotiated" &&
    currentUser &&
    String(transaction.seller_id) === String(currentUser.id);

  async function loadConversation() {
    try {
      const data = await api(`/messages/channels/${channelId}`);

      setChannel(data.channel);
      setMessages(data.messages || []);

      if (data.channel?.transaction_id) {
        try {
          const tx = await api(`/transactions/${data.channel.transaction_id}`);
          setTransaction(tx.transaction || null);
        } catch {
          setTransaction(null);
        }
      } else {
        setTransaction(null);
      }

      setStatus("success");

      // Server marked this channel as read; update other UI pieces.
      window.dispatchEvent(new CustomEvent("messages-unread-changed"));
    } catch (err) {
      console.error(err);
      const msg = err?.message || "Unable to load conversation";
      // Channels (and their messages) can be deleted when a listing expires/cancels,
      // or when stale negotiations are cleaned up. In those cases, return the user
      // to the main conversations list.
      const shouldReturnToList =
        msg === "Channel not found"
        || /not authorized to view this conversation/i.test(msg)
        || /not authorized/i.test(msg);

      if (shouldReturnToList) {
        showToast("That conversation is no longer available.", "info");
        navigate("/messages");
        return;
      }

      setError(msg);
      setStatus("error");
    }
  }

  useEffect(() => {
    loadConversation();
  }, [channelId]);

  useEffect(() => {
    setDidNotifyHere(false);
  }, [channelId]);

  useEffect(() => {
    // New channel: allow one initial "jump to latest".
    didInitialScrollRef.current = false;
  }, [channelId]);

  useEffect(() => {
    if (status !== "success" || !channelId) return;
    const interval = setInterval(loadConversation, 5000);
    return () => clearInterval(interval);
  }, [status, channelId]);

  useEffect(() => {
    if (
      status === "success" &&
      messages.length > 0 &&
      messagesContainerRef.current
    ) {
      const el = messagesContainerRef.current;
      const scroll = () => {
        el.scrollTop = el.scrollHeight;
      };
      requestAnimationFrame(scroll);
      const scrollToBottom = () => { el.scrollTop = el.scrollHeight; };

      // On open, always jump to the most recent message.
      if (!didInitialScrollRef.current) {
        didInitialScrollRef.current = true;
        requestAnimationFrame(scrollToBottom);
        return;
      }

      // After that, only auto-scroll if the user is already near the bottom.
      if (isNearBottomRef.current) {
        requestAnimationFrame(scrollToBottom);
      }
    }
  }, [status, messages]);

  function handleMessagesScroll(e) {
    const el = e.currentTarget;
    const thresholdPx = 80;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceFromBottom <= thresholdPx;
  }

  async function handleSend(e) {
    e.preventDefault();

    const trimmed = content.trim();
    if (!trimmed) return;

    setError("");

    try {
      const data = await api(`/messages/channels/${channelId}`, {
        method: "POST",
        body: JSON.stringify({ content: trimmed })
      });

      setMessages((prev) => [...prev, data.message]);
      setContent("");

      // Notify Messages page to refresh channel list when navigating back.
      window.dispatchEvent(new CustomEvent("messages-channels-updated"));
    } catch (err) {
      console.error(err);
      setError(err.message);
    }
  }

  const canNotifyHere =
    !!transaction &&
    transaction.status === "accepted" &&
    currentUser &&
    (String(transaction.seller_id) === String(currentUser.id) || String(transaction.buyer_id) === String(currentUser.id));

  async function handleNotifyHere() {
    if (!canNotifyHere || notifyingHere) return;
    setNotifyingHere(true);
    setError("");
    try {
      const meetupName = channel?.dining_hall ? ` at ${channel.dining_hall}` : "";
      const data = await api(`/messages/channels/${channelId}`, {
        method: "POST",
        body: JSON.stringify({ content: `I am outside the dining hall${meetupName}.` }),
      });
      if (data?.message) {
        setMessages((prev) => [...prev, data.message]);
      }
      setDidNotifyHere(true);
      window.dispatchEvent(new CustomEvent("messages-channels-updated"));
    } catch (err) {
      console.error(err);
      setError(err.message);
      showToast(err.message, "error");
    } finally {
      setNotifyingHere(false);
    }
  }

  const MAX_WORDS = 200;

  function renderMeetupBannerDetails(contentStr) {
    if (!contentStr || typeof contentStr !== "string") return null;
    const parts = contentStr.split(" \u00b7 ");
    if (parts.length < 3) {
      return <p style={{ margin: 0, color: "var(--text-secondary)" }}>{contentStr}</p>;
    }

    const [meetAtRaw, dateStr, timeStr] = parts;
    const diningHall = meetAtRaw.replace(/^Meet at\s+/i, "").trim();

    return (
      <div className="conversation-meetup-details">
        <span className="conversation-meetup-item">
          <IconPin className="conversation-meetup-icon conversation-meetup-icon--pin" />
          {diningHall || meetAtRaw}
        </span>
        <span className="conversation-meetup-item">
          <IconClock className="conversation-meetup-icon conversation-meetup-icon--clock" />
          {timeStr}
        </span>
        <span className="conversation-meetup-item">
          <IconCalendar className="conversation-meetup-icon conversation-meetup-icon--calendar" />
          {dateStr}
        </span>
      </div>
    );
  }

  function handleContentChange(e) {
    const newVal = e.target.value;
    const words = newVal.trim().split(/\s+/).filter(Boolean);

    if (words.length < MAX_WORDS) {
      setContent(newVal);
    } else if (words.length === MAX_WORDS) {
      if (!newVal.endsWith(" ")) {
        setContent(newVal);
      } else {
        setContent(words.join(" "));
      }
    } else {
      setContent(words.slice(0, MAX_WORDS).join(" "));
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (content.trim()) {
        handleSend(e);
      }
    }
  }
  const otherUserName = (() => {
    if (!channel) return "Conversation";
    if (currentUser && String(channel.user1_id) === String(currentUser.id)) {
      return channel.user2_name || "Conversation";
    }
    if (currentUser && String(channel.user2_id) === String(currentUser.id)) {
      return channel.user1_name || "Conversation";
    }
    return channel.user1_name || channel.user2_name || "Conversation";
  })();

  const qtyNum = Number(channel?.quantity);
  const qty = Number.isFinite(qtyNum) ? qtyNum : null;
  const qtyLabel = qty == null ? "" : `${qty} ${qty === 1 ? "swipe" : "swipes"}`;

  const eventDetails = channel
    ? [
        channel.dining_hall,
        channel.date ? formatDateMDY(channel.date) : "",
        formatTimeRange12(channel.start_time, channel.end_time),
        qtyLabel,
      ].filter(Boolean).join(" \u00b7 ")
    : "";

  const hasPinnedMeetupDetails =
    !!channel && !!channel.dining_hall && !!channel.date && !!channel.start_time && !!channel.end_time;

  function renderPinnedMeetupDetails() {
    if (!hasPinnedMeetupDetails) return null;
    const dateStr = formatDateMDY(channel.date);
    const timeStr = formatTimeRange12(channel.start_time, channel.end_time);
    const qtyNum = Number(channel.quantity);
    const qty = Number.isFinite(qtyNum) ? qtyNum : null;
    const qtyLabel = qty == null ? "" : `${qty} ${qty === 1 ? "swipe" : "swipes"}`;
    return (
      <div className="conversation-pinned-meetup">
        <p className="conversation-banner-label">Meetup details</p>
        <div className="conversation-meetup-details">
          <span className="conversation-meetup-item">
            <IconPin className="conversation-meetup-icon conversation-meetup-icon--pin" />
            {channel.dining_hall}
          </span>
          <span className="conversation-meetup-item">
            <IconClock className="conversation-meetup-icon conversation-meetup-icon--clock" />
            {timeStr}
          </span>
          <span className="conversation-meetup-item">
            <IconCalendar className="conversation-meetup-icon conversation-meetup-icon--calendar" />
            {dateStr}
          </span>
          {qtyLabel && (
            <span className="conversation-meetup-item">
              <IconSwipe className="conversation-meetup-icon conversation-meetup-icon--swipe" />
              {qtyLabel}
            </span>
          )}
        </div>
      </div>
    );
  }

  async function handleAcceptOffer() {
    if (!transaction?.id || accepting) return;
    setAccepting(true);
    setError("");
    try {
      const data = await api(`/transactions/${transaction.id}/accept`, { method: "POST" });
      showToast(data.message || "Offer accepted!");
      const tx = await api(`/transactions/${transaction.id}`);
      setTransaction(tx.transaction || null);
      window.dispatchEvent(new CustomEvent("messages-channels-updated"));
    } catch (err) {
      setError(err.message);
      showToast(err.message, "error");
    } finally {
      setAccepting(false);
    }
  }

  const hasMarkedComplete = !!transaction?.my_completed_confirmation;

  const canComplete =
    !!transaction &&
    transaction.status === "accepted" &&
    currentUser &&
    (String(transaction.seller_id) === String(currentUser.id) || String(transaction.buyer_id) === String(currentUser.id)) &&
    !hasMarkedComplete;
  const canRate = !!transaction && transaction.status === "completed";

  const openRate = () => setModal({ type: "rate", rating: null, hoverRating: null, processing: false });
  const openCompleteConfirm = () => setModal({ type: "complete", processing: false });

  useEffect(() => {
    if (!canAcceptOffer) setAcceptArmed(false);
  }, [canAcceptOffer, channelId]);

  useEffect(() => {
    let active = true;
    async function loadCanRate() {
      if (!transaction?.id || transaction.status !== "completed") {
        setCanRateTxn(false);
        setHasRatedTxn(false);
        return;
      }
      try {
        const data = await api(`/ratings/can-rate/${transaction.id}`);
        if (!active) return;
        setCanRateTxn(!!data.canRate);
        setHasRatedTxn(!data.canRate && data.reason === "Already rated");
      } catch (e) {
        if (!active) return;
        // If this fails, fall back to showing the rate option when completed.
        setCanRateTxn(true);
        setHasRatedTxn(false);
      }
    }
    loadCanRate();
    return () => {
      active = false;
    };
  }, [transaction?.id, transaction?.status]);

  const confirmComplete = async () => {
    if (!transaction?.id) return;
    setModal((m) => ({ ...m, processing: true }));
    try {
      const data = await api(`/transactions/${transaction.id}/complete`, { method: "POST" });
      setModal(null);
      showToast(data.message);
      const tx = await api(`/transactions/${transaction.id}`);
      setTransaction(tx.transaction || null);
      window.dispatchEvent(new CustomEvent("messages-channels-updated"));
    } catch (err) {
      showToast(err.message, "error");
      setModal((m) => ({ ...m, processing: false }));
    }
  };

  const confirmRate = async () => {
    if (!transaction?.id) return;
    setModal((m) => ({ ...m, processing: true }));
    try {
      const data = await api("/ratings", {
        method: "POST",
        body: JSON.stringify({
          transactionId: transaction.id,
          rating: Number(modal.rating),
        }),
      });
      setModal(null);
      showToast(data.message);
      window.dispatchEvent(new CustomEvent("messages-channels-updated"));
      setCanRateTxn(false);
      setHasRatedTxn(true);
      navigate("/messages");
    } catch (err) {
      showToast(err.message, "error");
      setModal((m) => ({ ...m, processing: false }));
    }
  };

  return (
    <div className="conversation-page container container--no-gradient">
      <div className={`conversation-page__header ${hasPinnedMeetupDetails ? "conversation-page__header--stacked" : ""}`}>
        <div>
          <h1 className="conversation-page__title">{otherUserName}</h1>
          {eventDetails && !hasPinnedMeetupDetails && (
            <p style={{ margin: "0.25rem 0 0", color: "var(--text-secondary)", fontSize: "0.95rem" }}>
              Event: {eventDetails}
            </p>
          )}
        </div>
        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
          <button
            type="button"
            className="conversation-page__back-btn"
            aria-label="Back to messages"
            onClick={async () => {
              try {
                const shouldClose =
                  (transaction?.status === "completed")
                  || (channel?.transaction_status === "completed");
                if (shouldClose) {
                  await api(`/messages/channels/${channelId}/close`, { method: "POST" });
                  window.dispatchEvent(new CustomEvent("messages-channels-updated"));
                  window.dispatchEvent(new CustomEvent("messages-unread-changed"));
                }
              } catch {
                // If close fails, still allow navigation.
              } finally {
                navigate("/messages");
              }
            }}
          >
            Back
          </button>
        </div>
        {hasPinnedMeetupDetails && (
          <div className="conversation-page__pinned">
            {renderPinnedMeetupDetails()}
          </div>
        )}
      </div>

      {status === "loading" && (
        <p style={{ color: "var(--text-secondary)" }}>Loading messages...</p>
      )}
      {status === "error" && (
        <p style={{ color: "var(--danger)" }}>{error}</p>
      )}

      {status === "success" && (
        <>
          {!!transaction && (
            (() => {
              const showAccept =
                transaction.status === "pending" &&
                transaction.type === "negotiated" &&
                canAcceptOffer;
              const showAcceptedSteps = transaction.status === "accepted";
              const showRateOnly = transaction.status === "completed" && canRateTxn;
              const hideAll = transaction.status === "completed" && hasRatedTxn;

              if (hideAll) return null;
              if (!showAccept && !showAcceptedSteps && !showRateOnly) return null;

              return (
                <div className="conversation-taskbar">
                  {showAccept && (
                    acceptArmed ? (
                      <>
                        <button
                          type="button"
                          className="conversation-taskbar__step conversation-taskbar__step--accept active"
                          onClick={() => setAcceptArmed(false)}
                          disabled={accepting}
                          title="Cancel"
                        >
                            Cancel
                        </button>
                        <button
                          type="button"
                          className="conversation-taskbar__step conversation-taskbar__step--confirm active"
                          onClick={async () => {
                            await handleAcceptOffer();
                            setAcceptArmed(false);
                          }}
                          disabled={accepting}
                          title="Confirm accepting this offer"
                        >
                          {accepting ? "Accepting..." : "Confirm"}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="conversation-taskbar__step conversation-taskbar__step--accept active"
                        onClick={() => setAcceptArmed(true)}
                        disabled={accepting}
                        title="Click again to confirm"
                      >
                        Accept offer
                      </button>
                    )
                  )}

                  {showAcceptedSteps && (
                    <>
                      {!didNotifyHere && (
                        <button
                          type="button"
                          className={`conversation-taskbar__step ${canNotifyHere ? "active" : "disabled"}`}
                          onClick={canNotifyHere ? handleNotifyHere : undefined}
                          disabled={!canNotifyHere || notifyingHere}
                          title={canNotifyHere ? "Send a quick message that you’ve arrived" : "Available after offer is accepted"}
                        >
                          {notifyingHere ? "Notifying..." : "Notify at Dining Hall"}
                        </button>
                      )}
                      <button
                        type="button"
                        className={`conversation-taskbar__step conversation-taskbar__step--complete ${canComplete ? "active" : "disabled"}`}
                        onClick={canComplete ? openCompleteConfirm : undefined}
                        disabled={!canComplete}
                        title={
                          hasMarkedComplete
                            ? "Waiting for the other person to confirm completion"
                            : (canComplete ? "Mark the meetup as completed" : "Available after offer is accepted")
                        }
                      >
                        {hasMarkedComplete ? "Waiting..." : "Mark complete"}
                      </button>
                    </>
                  )}

                  {showRateOnly && (
                    <button
                      type="button"
                      className="conversation-taskbar__step active"
                      onClick={openRate}
                      title="Rate this meetup"
                    >
                      Rate
                    </button>
                  )}
                </div>
              );
            })()
          )}

          <div className="conversation-panel">
            {messages.length === 0 ? (
              <>
                <p style={{ color: "var(--text-muted)" }}>No messages yet.</p>
              </>
            ) : (
              <div
                ref={messagesContainerRef}
                className="conversation-messages"
                onScroll={handleMessagesScroll}
>
                {messages.map((message) => {
                  const isSystem = message.sender_id === "system";
                  const isOwn =
                    currentUser &&
                    String(message.sender_id) === String(currentUser.id);

		if (isSystem) {
  const isMeetupBanner =
    message.content && message.content.startsWith("Meet at ");

  return (
    <div
      key={message.id}
      className={`conversation-row conversation-row--center ${
        isMeetupBanner ? "conversation-row--meetup-banner" : ""
      }`}
    >
      <div
        className={`conversation-bubble conversation-bubble--system ${
          isMeetupBanner ? "conversation-bubble--meetup-details" : ""
        }`}
      >
        {isMeetupBanner && (
          <p className="conversation-banner-label">Meetup details</p>
        )}
        {isMeetupBanner ? (
          renderMeetupBannerDetails(message.content)
        ) : (
          <p
            style={{
              margin: 0,
              color: "var(--text-secondary)"
            }}
          >
            {message.content}
          </p>
        )}
      </div>
    </div>
  );
}
                  return (
                    <div
                      key={message.id}
                      className={`conversation-row ${
                        isOwn
                          ? "conversation-row--right"
                          : "conversation-row--left"
                      }`}
                    >
                      <div className="conversation-bubble-wrapper">
                        <div
                          className={`conversation-bubble ${
                            isOwn
                              ? "conversation-bubble--own"
                              : "conversation-bubble--other"
                          }`}
                        >
                          {!isOwn && (
                            <strong className="conversation-sender">
                              {message.sender_name}
                            </strong>
                          )}
                          <p className="conversation-content">
                            {message.content}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <form className="conversation-form" onSubmit={handleSend}>
            <textarea
              value={content}
              onChange={handleContentChange}
              onKeyDown={handleKeyDown}
              placeholder="Type your message..."
              rows="4"
              className="conversation-input"
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!content.trim()}
            >
              Send Message
            </button>
          </form>
        </>
      )}

      {modal?.type === "rate" && (
        <Modal
          title="Rate this meetup"
          onClose={() => setModal(null)}
          onConfirm={confirmRate}
          confirmText={modal.processing ? "Submitting..." : "Confirm"}
          confirmDisabled={modal.processing || !modal.rating}
          confirmClassName="btn btn-secondary"
        >
          <div className="form-group">
            <label>Rating</label>
            <div className="rating-stars-row">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`rating-star ${
                    (modal.hoverRating != null ? modal.hoverRating : modal.rating) >= value
                      ? "rating-star--active"
                      : ""
                  }`}
                  onClick={() => setModal((m) => ({ ...m, rating: value }))}
                  onMouseEnter={() => setModal((m) => ({ ...m, hoverRating: value }))}
                  onMouseLeave={() => setModal((m) => ({ ...m, hoverRating: null }))}
                  aria-label={`${value} star${value > 1 ? "s" : ""}`}
                >
                  ★
                </button>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {modal?.type === "complete" && (
        <Modal
          title="Mark complete"
          onClose={() => (modal.processing ? null : setModal(null))}
          onConfirm={confirmComplete}
          confirmText={modal.processing ? "Marking..." : "Confirm"}
          confirmDisabled={modal.processing}
          confirmClassName="btn btn-secondary"
        >
          <p style={{ margin: 0, color: "var(--text-secondary)" }}>
            Mark this meetup as completed?
          </p>
        </Modal>
      )}
    </div>
  );
}
