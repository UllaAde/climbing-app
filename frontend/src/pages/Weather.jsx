import { useState } from 'react';

const ICONS = {
  clear: '☀',
  partly: '⛅',
  cloudy: '☁',
  rain: '☂',
  snow: '❄',
  storm: '⚡',
  default: '◐',
};

function pickIcon(code, temp) {
  if (code === 0 || code === 1) return ICONS.clear;
  if (code === 2) return ICONS.partly;
  if (code === 3) return ICONS.cloudy;
  if (code >= 51 && code <= 67) return ICONS.rain;
  if (code >= 71 && code <= 77) return ICONS.snow;
  if (code >= 95) return ICONS.storm;
  if (temp > 25) return ICONS.clear;
  if (temp < 0) return ICONS.snow;
  return ICONS.default;
}

function buildAdvice(temp, code) {
  const notes = [];
  const equipment = [];
  const alerts = [];

  if (temp < -10) {
    notes.push('Extreme cold — limit time outside');
    equipment.push('Insulated jacket, thermal layers, heavy gloves');
    alerts.push('Risk of frostbite');
  } else if (temp < 0) {
    notes.push('Below freezing — dress in layers');
    equipment.push('Winter jacket, hat, gloves, warm boots');
  } else if (temp < 10) {
    notes.push('Cool conditions — bring a fleece');
    equipment.push('Fleece, long sleeves');
  } else if (temp < 20) {
    notes.push('Mild weather — ideal for climbing');
  } else if (temp < 30) {
    notes.push('Warm — keep hydrated');
    equipment.push('Sunscreen, at least 2L of water');
  } else {
    notes.push('Hot — avoid climbing at midday');
    equipment.push('Sunscreen, extra water');
  }

  if (code >= 51 && code <= 67) {
    notes.push('Rain likely — waterproof layer needed');
    equipment.push('Rain shell, waterproof pack cover');
  }
  if (code >= 71 && code <= 77) {
    notes.push('Snow expected — watch your footing');
    equipment.push('Waterproof boots, traction spikes');
  }
  if (code >= 95) {
    notes.push('Thunderstorms — find shelter');
    alerts.push('Lightning hazard');
  }

  return { notes, equipment, alerts };
}

async function lookupCity(name) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=en&format=json`;
  const res = await fetch(url);
  const json = await res.json();
  if (!json.results || json.results.length === 0) throw new Error('Not found');
  const first = json.results[0];
  return {
    label: `${first.name}, ${first.country}`,
    lat: first.latitude,
    lon: first.longitude,
  };
}

async function loadForecast(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&hourly=temperature_2m,weathercode&timezone=auto`;
  const res = await fetch(url);
  return res.json();
}

export default function Weather() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');

  async function handleSearch() {
    if (!query.trim()) {
      setMessage('Please enter a city name');
      return;
    }
    setBusy(true);
    setMessage('');
    setData(null);
    try {
      const city = await lookupCity(query);
      const forecast = await loadForecast(city.lat, city.lon);
      const now = forecast.current_weather;
      setData({
        label: city.label,
        temp: Math.round(now.temperature),
        wind: now.windspeed,
        code: now.weathercode,
        hours: forecast.hourly.temperature_2m.slice(0, 24),
        times: forecast.hourly.time.slice(0, 24),
        codes: forecast.hourly.weathercode?.slice(0, 24) || [],
      });
    } catch {
      setMessage('Could not find that location');
    } finally {
      setBusy(false);
    }
  }

  const advice = data ? buildAdvice(data.temp, data.code) : null;
  const icon = data ? pickIcon(data.temp, data.code) : '◐';

  return (
    <div className="weather-page">
      <header className="weather-intro">
        <h1 className="weather-intro__title">Weather</h1>
        <p className="weather-intro__text">
          Check current conditions and gear recommendations for any climbing destination.
        </p>
      </header>

      <div className="weather-search">
        <span className="weather-search__icon" aria-hidden="true">⌕</span>
        <input
          type="text"
          placeholder="Search city or country"
          aria-label="Search city or country"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
          className="weather-search__input"
        />
        <button onClick={handleSearch} disabled={busy} className="weather-search__button">
          {busy ? 'Searching' : 'Search'}
        </button>
      </div>

      {message && <div className="weather-error" role="alert">{message}</div>}

      {data && advice && (
        <div className="weather-content">
          <section className="weather-now">
            <div className="weather-now__left">
              <div className="weather-now__label">Current conditions</div>
              <h2 className="weather-now__location">{data.label}</h2>
              <div className="weather-now__wind">Wind {data.wind} km/h</div>
            </div>
            <div className="weather-now__right">
              <div className="weather-now__icon">{icon}</div>
              <div className="weather-now__degrees">{data.temp}<span>°C</span></div>
            </div>
          </section>

          <section className="weather-advice">
            {advice.notes.length > 0 && (
              <div className="weather-advice__card">
                <div className="weather-advice__title">Safety notes</div>
                <ul>{advice.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
              </div>
            )}
            {advice.equipment.length > 0 && (
              <div className="weather-advice__card">
                <div className="weather-advice__title">Recommended gear</div>
                <ul>{advice.equipment.map((e, i) => <li key={i}>{e}</li>)}</ul>
              </div>
            )}
            {advice.alerts.length > 0 && (
              <div className="weather-advice__card weather-advice__card--danger">
                <div className="weather-advice__title">Warnings</div>
                <ul>{advice.alerts.map((a, i) => <li key={i}>{a}</li>)}</ul>
              </div>
            )}
          </section>

          <section className="weather-forecast">
            <div className="weather-forecast__title">Next 24 hours</div>
            <div className="weather-forecast__list">
              {data.hours.map((t, i) => {
                const time = new Date(data.times[i]);
                const hour = time.getHours();
                const day = time.toLocaleDateString('en-US', { weekday: 'short' });
                const newDay = i === 0 || new Date(data.times[i]).getDate() !== new Date(data.times[i - 1]).getDate();
                return (
                  <div key={i} className="weather-hour">
                    {newDay && <div className="weather-hour__day">{day}</div>}
                    <div className="weather-hour__time">{hour}:00</div>
                    <div className="weather-hour__icon">{pickIcon(t, data.codes[i])}</div>
                    <div className="weather-hour__temp">{Math.round(t)}°</div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}