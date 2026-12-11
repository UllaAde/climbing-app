import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { forum } from '../api';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const markdownComponents = { img: () => null };

export function Tags({ topic }) {
  return <ul className="forum__tags" aria-label="Discussion tags">
    {[topic.category, topic.discipline, topic.grade, topic.location, topic.partner_status]
      .filter(Boolean).map((tag, index) => <li key={index}>{tag}</li>)}
  </ul>;
}

function AreaLink({ post, children }) {
  return <a href={`/events/${encodeURIComponent(post.area_slug)}`}>{children}</a>;
}

function PartnerDetails({ topic, linkLocation }) {
  return <dl className="forum__partner" aria-label="Meetup details">
    <div><dt>When</dt><dd>{topic.partner_timeframe}</dd></div>
    <div><dt>Where</dt><dd>{linkLocation ? <AreaLink post={topic}>{topic.location}</AreaLink> : topic.location}</dd></div>
    <div><dt>Climbing</dt><dd>{[topic.discipline, topic.grade].filter(Boolean).join(' · ')}</dd></div>
  </dl>;
}

export default function ForumPost({
  post, topicId, user, reply = false, accepted, canAccept, moderator, voteBusy, visibleReplies,
  onVote, onEdit, onRemove, onQuote, onAccept,
}) {
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const own = user.id === post.user_id;
  const canDelete = own || moderator;
  const replyId = reply ? post.id : null;
  const isPartnerPost = !reply && post.category === 'Partner Finder' && Boolean(post.partner_timeframe);
  const linkLocation = isPartnerPost && post.area_slug &&
    post.location?.trim().toLowerCase() === post.area_title?.trim().toLowerCase();

  async function submitReport(event) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get('reason');
    setReportBusy(true);
    setReportError('');
    try {
      await forum.report(topicId, replyId, reason);
      setReporting(false);
      setReported(true);
    } catch (failure) {
      setReportError(failure.message);
    } finally {
      setReportBusy(false);
    }
  }

  async function deletePost() {
    setDeleting(true);
    try {
      await onRemove();
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  return <article id={reply && !post.pending ? `reply-${post.id}` : undefined}
    className={`forum__post${accepted ? ' forum__post--accepted' : ''}`}
    aria-label={reply ? `Reply by ${post.author}` : 'Original post'}>
    {isPartnerPost ? <div className="forum__partner-header">
      <span>Partner Finder</span>
      <span className={post.partner_status === 'Open' ? 'forum__partner-open' : undefined}>
        {post.partner_status}
      </span>
    </div> : !reply && <Tags topic={post} />}
    {accepted && <p className="forum__accepted">Accepted Beta / Best Answer</p>}
    <header className="forum__author">
      <span className="forum__avatar" aria-hidden="true">{Array.from(post.author)[0]?.toUpperCase()}</span>
      <div>
        <strong>{post.author}</strong>
        <p className="forum__meta">
          {post.author_location && <>{post.author_location} · </>}
          <time dateTime={post.created_at}>{dateFormat.format(new Date(post.created_at))}</time>
          {post.edited_at && <> · Edited <time dateTime={post.edited_at}>{dateFormat.format(new Date(post.edited_at))}</time></>}
        </p>
      </div>
    </header>
    {post.quote_id && <blockquote className="forum__quote">
      {post.quote_available ? <>
        {visibleReplies?.has(post.quote_id) && <a href={`#reply-${post.quote_id}`}>Quoted reply</a>}
        <p>{post.quote_excerpt}</p>
      </> : <p>The quoted reply is unavailable.</p>}
    </blockquote>}
    <div className="forum__markdown">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents} skipHtml>{post.body}</ReactMarkdown>
    </div>
    {isPartnerPost && <PartnerDetails topic={post} linkLocation={linkLocation} />}
    {post.area_slug && !linkLocation && <p className="forum__reference">
      <AreaLink post={post}>Climbing area: {post.area_title}</AreaLink>
    </p>}
    {(post.preview || Boolean(post.has_photo)) && <img className="forum__photo" loading="lazy"
      src={post.preview || `${forum.photo(topicId, replyId)}?v=${encodeURIComponent(post.edited_at ?? post.created_at)}`}
      alt="Photo attached to this climbing discussion" />}
    {post.pending ? <p role="status">Posting reply…</p> : <div className="forum__actions forum__post-actions">
      {own ? (post.helpful_count > 0 && <span className="forum__meta">{post.helpful_count} helpful</span>) : <>
        <button type="button" className="filter-btn" aria-pressed={Boolean(post.voted)} disabled={voteBusy} onClick={onVote}>
          Helpful · {post.helpful_count}
        </button>
        <button type="button" className="filter-btn" disabled={reported} onClick={() => setReporting(!reporting)}>
          {reported ? 'Reported' : 'Report'}
        </button>
      </>}
      {onQuote && <button type="button" className="filter-btn" onClick={onQuote}>Quote reply</button>}
      {canAccept && <button type="button" className="filter-btn" onClick={onAccept}>
        {accepted ? 'Remove accepted answer' : 'Mark as best answer'}
      </button>}
      {canDelete && <div className="forum__manage">
        {own && <button type="button" onClick={onEdit}>Edit</button>}
        <button type="button" onClick={() => setConfirmDelete(true)}>Delete</button>
      </div>}
    </div>}
    {confirmDelete && <div className="forum__notice">
      <p>{reply ? 'Delete this reply?' : 'Delete this discussion and hide its replies?'}</p>
      <div className="forum__actions">
        <button type="button" className="filter-btn" disabled={deleting} onClick={deletePost}>Confirm delete</button>
        <button type="button" className="filter-btn" disabled={deleting} onClick={() => setConfirmDelete(false)}>Cancel</button>
      </div>
    </div>}
    {reported && <p role="status" className="forum__meta">Report sent for moderation.</p>}
    {reporting && <form className="forum__form" onSubmit={submitReport}>
      <label>Reason for reporting<textarea name="reason" minLength={5} maxLength={500} required /></label>
      {reportError && <p role="alert">{reportError}</p>}
      <button className="filter-btn" disabled={reportBusy}>Send report</button>
    </form>}
  </article>;
}
