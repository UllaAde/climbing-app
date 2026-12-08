import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { forum } from '../api';

const categories = ['Climbing areas', 'Equipment', 'Trip planning', 'General'];
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

function Author({ post }) {
  return (
    <p className="forum__meta">
      Member #{post.user_id} · <time dateTime={post.created_at}>{dateFormat.format(new Date(post.created_at))}</time>
    </p>
  );
}

export default function Forum({ user }) {
  const { topicId } = useParams();
  if (user === undefined) return <p role="status">Checking your session…</p>;
  if (!user) return <p><Link to="/login">Log in</Link> to read and join the climbing forum.</p>;
  return <ForumContent key={`${user.id}/${topicId ?? ''}`} topicId={topicId} />;
}

function ForumContent({ topicId }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [category, setCategory] = useState(categories[0]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [loadError, setLoadError] = useState('');
  const [postError, setPostError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const request = topicId ? forum.topic(topicId) : forum.list();
    request.then(
      result => { if (active) setData(result); },
      error => { if (active) setLoadError(error.message); },
    );
    return () => { active = false; };
  }, [topicId]);

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    if (!body.trim() || (!topicId && !title.trim())) {
      setPostError('Enter text before posting.');
      return;
    }
    setPostError('');
    setSubmitting(true);
    try {
      if (topicId) {
        const reply = await forum.reply(topicId, body);
        setData(topic => ({ ...topic, replies: [...topic.replies, reply] }));
        setBody('');
      } else {
        const topic = await forum.create({ title, category, body });
        navigate(`/forum/${topic.id}`);
      }
    } catch (error) {
      setPostError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="forum">
      {topicId && <Link to="/forum">Back to forum</Link>}
      <h1 className="page-title">{topicId ? data?.title ?? 'Discussion' : 'Climbing forum'}</h1>
      {loadError && <p role="alert">{loadError}</p>}
      {!data && !loadError && <p role="status">Loading discussions…</p>}

      {data && (topicId ? (
        <>
          <article className="forum__post">
            <p className="forum__category">{data.category}</p>
            <Author post={data} />
            <p className="forum__body">{data.body}</p>
          </article>
          <h2>Replies ({data.replies.length})</h2>
          {data.replies.map(reply => (
            <article key={reply.id} className="forum__post">
              <Author post={reply} />
              <p className="forum__body">{reply.body}</p>
            </article>
          ))}
        </>
      ) : (
        <>
          <p className="page-subtitle">Ask about climbing areas, compare equipment, or plan a trip with other members.</p>
          {data.length === 0 ? <p>No discussions yet. Start one below.</p> : (
            <ul className="forum__topics">
              {data.map(topic => (
                <li key={topic.id}>
                  <div>
                    <p className="forum__category">{topic.category}</p>
                    <Link to={`/forum/${topic.id}`}>{topic.title}</Link>
                  </div>
                  <span className="forum__meta">{topic.reply_count} {topic.reply_count === 1 ? 'reply' : 'replies'}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      ))}

      {data && (
        <form className="forum__form" onSubmit={submit}>
          <h2>{topicId ? 'Write a reply' : 'Start a discussion'}</h2>
          {postError && <p role="alert">{postError}</p>}
          {!topicId && (
            <>
              <label>
                Category
                <select value={category} onChange={event => setCategory(event.target.value)} disabled={submitting}>
                  {categories.map(option => <option key={option}>{option}</option>)}
                </select>
              </label>
              <label>
                Title
                <input value={title} onChange={event => setTitle(event.target.value)} maxLength={120} required disabled={submitting} />
              </label>
            </>
          )}
          <label>
            Message
            <textarea value={body} onChange={event => setBody(event.target.value)} rows={5} maxLength={4000} required disabled={submitting} />
          </label>
          <button type="submit" className="filter-btn active" disabled={submitting}>
            {submitting ? 'Posting…' : topicId ? 'Post reply' : 'Post discussion'}
          </button>
        </form>
      )}
    </section>
  );
}
