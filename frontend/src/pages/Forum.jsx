import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { forum } from '../api';
import ForumComposer, { SelectOptions } from '../components/ForumComposer';
import ForumPost, { Tags } from '../components/ForumPost';
import { categories, disciplines } from '../forumOptions';

const initialFilters = { q: '', category: '', discipline: '', grade: '', location: '', sort: 'activity', saved: false };
const pageSize = 25;

function Skeleton() {
  return <div className="forum__loading" role="status" aria-label="Loading forum">
    {[1, 2, 3].map(row => <span key={row} aria-hidden="true" />)}
  </div>;
}

export default function Forum({ user }) {
  const { topicId } = useParams();
  if (user === undefined) return <Skeleton />;
  if (topicId && !/^[1-9][0-9]{0,15}$/.test(topicId)) return <p>Discussion not found. <Link to="/forum">Back to forum</Link></p>;
  if (!user) return <section className="forum">
    <h1 className="page-title">Climbing forum</h1>
    <p><Link to="/login" state={{ forumPath: topicId ? '/forum/' + topicId : '/forum' }}>Log in</Link> to read and join the climbing forum.</p>
  </section>;
  return <section className="forum">
    {topicId ? <Discussion key={user.id + '/' + topicId} topicId={topicId} user={user} />
      : <ForumIndex key={user.id} />}
  </section>;
}

function ForumIndex() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState(initialFilters);
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [compose, setCompose] = useState(false);
  const [moderate, setModerate] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const params = Object.fromEntries(Object.entries({ ...filters, before: offset }).filter(([, value]) => value !== ''));
    forum.list(params, controller.signal).then(
      result => { if (!controller.signal.aborted) setData(result); },
      failure => { if (!controller.signal.aborted) setError(failure.message); },
    );
    return () => controller.abort();
  }, [filters, offset, attempt]);

  function search(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setData(null);
    setError('');
    setOffset(0);
    setFilters({ ...Object.fromEntries(fields), saved: fields.has('saved') });
  }

  function page(next) {
    setData(null);
    setError('');
    setOffset(next);
  }

  return <>
    <header className="forum__heading">
      <div>
        <h1 className="page-title">Climbing forum</h1>
        <p className="page-subtitle">Share beta, compare gear, and find climbing partners.</p>
      </div>
      <button type="button" className="filter-btn active" onClick={() => setCompose(!compose)}>
        {compose ? 'Hide composer' : 'New discussion'}
      </button>
    </header>
    {compose && <ForumComposer topic onCancel={() => setCompose(false)} onSubmit={async values => {
      const result = await forum.create(values);
      navigate('/forum/' + result.id);
    }} />}
    <form className="forum__form" onSubmit={search} aria-label="Filter discussions">
      <div className="forum__fields">
        <label>Keywords<input type="search" name="q" maxLength={100} /></label>
        <label>Category<select name="category"><SelectOptions values={categories} placeholder="All categories" /></select></label>
        <label>Discipline<select name="discipline"><SelectOptions values={disciplines} placeholder="All disciplines" /></select></label>
        <label>Grade<input name="grade" maxLength={80} placeholder="e.g. V4" /></label>
        <label>Location<input name="location" maxLength={80} placeholder="Crag or gym" /></label>
        <label>Sort by<select name="sort">
          <option value="activity">Latest activity</option><option value="newest">Newest</option>
          <option value="top">Most helpful (top)</option><option value="unanswered">Unanswered</option>
        </select></label>
      </div>
      <div className="forum__actions">
        <button className="filter-btn active">Apply filters</button>
        <label className="forum__checkbox"><input type="checkbox" name="saved" /> Bookmarked only</label>
      </div>
    </form>
    {data?.moderator && <button type="button" className="filter-btn" onClick={() => setModerate(!moderate)}>
      {moderate ? 'Hide reports' : 'Moderation queue'}
    </button>}
    {moderate && <ModerationQueue />}
    {error && <div role="alert">{error} <button type="button" className="filter-btn" onClick={() => {
      setError('');
      setAttempt(value => value + 1);
    }}>Retry</button></div>}
    {!data && !error && <Skeleton />}
    {data && (data.topics.length ? <ul className="forum__topics">
      {data.topics.map(topic => <li key={topic.id}>
        <div>
          <Tags topic={topic} />
          <Link className="forum__topic-title" to={'/forum/' + topic.id}>{topic.title}</Link>
          <p className="forum__meta">Started by {topic.author}</p>
        </div>
        <div className="forum__topic-stats">
          <span>{topic.reply_count} {topic.reply_count === 1 ? 'reply' : 'replies'} · {topic.helpful_count} helpful</span>
          {topic.accepted_reply_id && <span className="forum__accepted">Answered</span>}
          {!!topic.unread && <span className="forum__unread">{topic.new_replies ? 'New replies' : 'Unread discussion'}</span>}
          {!!topic.bookmarked && <span>Bookmarked</span>}
        </div>
      </li>)}
    </ul> : <p className="empty">No discussions match these filters.</p>)}
    {data && (offset > 0 || data.has_more) && <nav className="forum__actions" aria-label="Discussion pages">
      <button type="button" className="filter-btn" disabled={!offset} onClick={() => page(offset - pageSize)}>Previous</button>
      <span className="forum__meta">Page {offset / pageSize + 1}</span>
      <button type="button" className="filter-btn" disabled={!data.has_more} onClick={() => page(offset + pageSize)}>Next</button>
    </nav>}
  </>;
}

function ModerationQueue() {
  const [reports, setReports] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    forum.reports().then(
      result => { if (active) setReports(result); },
      failure => { if (active) setError(failure.message); },
    );
    return () => { active = false; };
  }, [attempt]);

  async function resolve(id) {
    setBusy(true);
    setError('');
    try {
      await forum.resolve(id);
      setAttempt(value => value + 1);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="forum__post" aria-label="Moderation queue">
    <h2>Open reports</h2>
    {error && <p role="alert">{error}</p>}
    {!reports && !error && <Skeleton />}
    {reports?.length === 0 && <p className="empty">No open reports.</p>}
    {reports?.map(report => <div key={report.id} className="forum__notice">
      {report.removed ? <p>{report.title} · Content removed</p> :
        <Link to={'/forum/' + report.topic_id + (report.reply_id ? '#reply-' + report.reply_id : '')}>
          {report.title}{report.reply_id ? ' · Reported reply' : ' · Original post'}
        </Link>}
      <p>{report.reason}</p>
      <button type="button" className="filter-btn" disabled={busy} onClick={() => resolve(report.id)}>Resolve report</button>
    </div>)}
  </section>;
}

function Discussion({ topicId, user }) {
  const navigate = useNavigate();
  const { hash } = useLocation();
  const focusReply = /^#reply-([1-9][0-9]{0,15})$/.exec(hash)?.[1];
  const composer = useRef(null);
  const [topic, setTopic] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(null);
  const [quote, setQuote] = useState(null);
  const [busyActions, setBusyActions] = useState({});
  const [olderBusy, setOlderBusy] = useState(false);
  const [olderCursor, setOlderCursor] = useState(null);

  useEffect(() => {
    if (!focusReply) window.scrollTo(0, 0);
  }, [topicId, focusReply]);

  useEffect(() => {
    const controller = new AbortController();
    forum.topic(topicId, { focusReply, signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(result?.replies)) throw new Error('The server did not return this discussion. Please try again.');
      const { featured_replies: featured = [], ...discussion } = result;
      const ids = new Set(discussion.replies.map(reply => reply.id));
      setTopic({
        ...discussion,
        reply_count: discussion.reply_count ?? discussion.replies.length,
        replies: [...discussion.replies, ...featured.filter(reply => !ids.has(reply.id))],
      });
      setOlderCursor(result.has_more ? result.replies.at(-1)?.id : null);
      if (result.unread) forum.read(topicId, result.revision).catch(() => {
        if (!controller.signal.aborted) setError('The discussion was opened, but its read status could not be saved.');
      });
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [topicId, attempt, focusReply]);

  const hasFocusedReply = topic?.replies.some(reply => String(reply.id) === focusReply);
  useEffect(() => {
    if (hasFocusedReply) document.getElementById('reply-' + focusReply)?.scrollIntoView({ block: 'center' });
  }, [focusReply, hasFocusedReply]);

  async function older() {
    setOlderBusy(true);
    setError('');
    try {
      const result = await forum.topic(topicId, { olderThan: olderCursor });
      setTopic(previous => {
        const ids = new Set(previous.replies.map(post => post.id));
        return { ...previous, replies: [...previous.replies, ...result.replies.filter(post => !ids.has(post.id))] };
      });
      setOlderCursor(result.has_more ? result.replies.at(-1)?.id : null);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setOlderBusy(false);
    }
  }

  function updatePost(replyId, fields) {
    setTopic(current => replyId == null ? { ...current, ...fields } : {
      ...current, replies: current.replies.map(post => post.id === replyId ? { ...post, ...fields } : post),
    });
  }

  async function optimistic(key, update, rollback, request, apply) {
    setBusyActions(current => ({ ...current, [key]: true }));
    setError('');
    update();
    try {
      apply(await request());
    } catch (failure) {
      rollback();
      setError(failure.message);
    } finally {
      setBusyActions(current => ({ ...current, [key]: false }));
    }
  }

  function vote(post, replyId) {
    const key = replyId ?? 'topic-vote';
    const enabled = !post.voted;
    const previous = { voted: post.voted, helpful_count: post.helpful_count };
    return optimistic(key,
      () => updatePost(replyId, { voted: enabled, helpful_count: previous.helpful_count + (enabled ? 1 : -1) }),
      () => updatePost(replyId, previous),
      () => forum.helpful(topicId, replyId, enabled),
      result => updatePost(replyId, result));
  }

  async function submitReply(values, preview) {
    const pending = {
      id: 'pending', body: values.body, user_id: user.id, author: 'You', created_at: new Date().toISOString(),
      quote_id: quote?.id, quote_available: Boolean(quote), quote_excerpt: quote?.body.slice(0, 200),
      preview, pending: true,
    };
    setTopic(current => ({ ...current, replies: [pending, ...current.replies], reply_count: current.reply_count + 1 }));
    try {
      const saved = await forum.reply(topicId, values);
      setTopic(current => ({ ...current, replies: current.replies.map(post => post.pending ? saved : post) }));
      setQuote(null);
      if (saved.revision === topic.revision + 1) {
        setTopic(current => ({ ...current, revision: saved.revision }));
        forum.read(topicId, saved.revision).catch(() => setError('Your reply was posted, but read status could not be saved.'));
      }
    } catch (failure) {
      setTopic(current => ({
        ...current, replies: current.replies.filter(post => !post.pending), reply_count: current.reply_count - 1,
      }));
      throw failure;
    }
  }

  async function remove(replyId) {
    setError('');
    try {
      await forum.remove(topicId, replyId);
      if (replyId == null) {
        navigate('/forum');
        return;
      }
      setTopic(current => ({
        ...current, accepted_reply_id: current.accepted_reply_id === replyId ? null : current.accepted_reply_id,
        replies: current.replies.filter(post => post.id !== replyId).map(post =>
          post.quote_id === replyId ? { ...post, quote_available: false, quote_excerpt: null } : post),
        reply_count: current.reply_count - 1,
      }));
    } catch (failure) {
      setError(failure.message);
    }
  }

  function renderPost(post, isReply, visibleReplies) {
    const replyId = isReply ? post.id : null;
    const key = replyId ?? 'topic';
    const accepted = isReply && post.id === topic.accepted_reply_id;
    return editing === key ? <ForumComposer key={key} initial={post} topic={!isReply}
      onCancel={() => setEditing(null)}
      onSubmit={async data => {
        const saved = await forum.edit(topicId, replyId, data);
        updatePost(replyId, saved);
        if (isReply) setTopic(current => ({
          ...current, replies: current.replies.map(item => item.quote_id === replyId
            ? { ...item, quote_excerpt: saved.body.slice(0, 200) } : item),
        }));
        setEditing(null);
      }} /> : <ForumPost key={key} post={post} topicId={topicId} user={user} reply={isReply}
        accepted={accepted} moderator={topic.moderator} visibleReplies={visibleReplies}
        voteBusy={busyActions[replyId ?? 'topic-vote']}
        canAccept={isReply && (topic.user_id === user.id || topic.moderator) && !busyActions.accept}
        onAccept={() => {
          const selected = accepted ? null : replyId;
          const previous = topic.accepted_reply_id;
          return optimistic('accept', () => updatePost(null, { accepted_reply_id: selected }),
            () => updatePost(null, { accepted_reply_id: previous }), () => forum.accept(topicId, selected),
            result => updatePost(null, result));
        }}
        onVote={() => vote(post, replyId)} onEdit={() => setEditing(key)} onRemove={() => remove(replyId)}
        onQuote={isReply ? () => {
          setQuote(post);
          composer.current?.querySelector('textarea')?.focus();
        } : undefined} />;
  }

  const replies = [...(topic?.replies ?? [])].sort((a, b) => {
    if (a.pending || b.pending) return Number(Boolean(b.pending)) - Number(Boolean(a.pending));
    const accepted = topic.accepted_reply_id;
    return Number(b.id === accepted) - Number(a.id === accepted) || b.id - a.id;
  });
  const visibleReplies = new Set(replies.map(post => post.id));
  return <>
    <Link to="/forum">Back to forum</Link>
    <header className="forum__heading">
      <h1 className="page-title">{topic?.title ?? 'Discussion'}</h1>
      {topic && <button type="button" className="filter-btn" aria-pressed={topic.bookmarked}
        disabled={busyActions.bookmark} onClick={() => optimistic('bookmark',
          () => updatePost(null, { bookmarked: !topic.bookmarked }),
          () => updatePost(null, { bookmarked: topic.bookmarked }),
          () => forum.bookmark(topicId, !topic.bookmarked), result => updatePost(null, result))}>
        {topic.bookmarked ? 'Bookmarked' : 'Bookmark'}
      </button>}
    </header>
    {error && <p role="alert">{error}{!topic && <> <button type="button" className="filter-btn" onClick={() => {
      setError('');
      setAttempt(value => value + 1);
    }}>Retry</button></>}</p>}
    {!topic && !error && <Skeleton />}
    {topic && <>
      {renderPost(topic, false, visibleReplies)}
      <h2>Replies ({topic.reply_count})</h2>
      <div ref={composer}><ForumComposer quote={quote} onClearQuote={() => setQuote(null)} onSubmit={submitReply} /></div>
      {topic.replies.length === 0 && <p className="empty">No replies yet.</p>}
      {replies.map(post => renderPost(post, true, visibleReplies))}
      {olderCursor && <button type="button" className="filter-btn" onClick={older} disabled={olderBusy}>
        {olderBusy ? 'Loading…' : 'Load older replies'}
      </button>}
    </>}
  </>;
}
