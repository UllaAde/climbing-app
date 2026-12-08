import BackButton from '../events/[slug]/BackButton';
import styles from './emergency.module.css';

export const metadata = {
  title: 'Emergency services and climbing safety',
  description: 'U.S. emergency contacts and what to do if a climber is injured, stranded, or missing.',
};

export default function EmergencyPage() {
  return (
    <main className={styles.guide}>
      <header className={styles.masthead}>
        <BackButton className={styles.back} />
        <h1>Climbing emergencies</h1>
      </header>
      <div className={styles.layout}>
        <section className={styles.callout} aria-labelledby="emergency-services">
          <h2 id="emergency-services">Emergency services in the United States</h2>
          <a className={styles.call} href="tel:911">Call 911</a>
          <p>Call for serious injury, immediate danger, or if someone is missing or stranded and needs rescue.</p>
          <ul>
            <li>Ambulance and emergency medical services</li>
            <li>Fire and police</li>
            <li>Search and rescue coordination</li>
          </ul>
          <p>Outside the United States, use the local emergency number.</p>
        </section>

        <div className={styles.instructions}>
          <section className={styles.section}>
            <h2>What to tell the dispatcher</h2>
            <ol>
              <li>Give your actual location. Share GPS coordinates if available, plus the crag, route, approach trail, or a nearby landmark.</li>
              <li>Say what happened, how many people need help, and whether anyone is stranded on the rock.</li>
              <li>Mention hazards that could affect rescuers and give a callback number. Follow the dispatcher’s instructions and stay on the line until told to hang up.</li>
            </ol>
            <a href="https://www.911.gov/calling-911/frequently-asked-questions/">Official 911 guidance</a>
          </section>

          <section className={styles.section}>
            <h2>What to do at the crag</h2>
            <dl className={styles.scenarios}>
              <div>
                <dt>After a serious fall</dt>
                <dd>Call for help. Keep the injured person warm and minimize movement unless there is immediate danger. Follow the dispatcher’s first-aid instructions.</dd>
              </div>
              <div>
                <dt>If a climber is stranded</dt>
                <dd>Request rescue and tell the dispatcher where the climber is on the wall. Keep the rest of the group clear of hazards and avoid attempting a rescue beyond your training.</dd>
              </div>
              <div>
                <dt>If someone is missing</dt>
                <dd>Report where and when they were last seen, their planned route, and what they were wearing. Keep your group together and follow rescuers’ instructions.</dd>
              </div>
              <div>
                <dt>If there is no mobile signal</dt>
                <dd>Use satellite SOS if you have it. If other people are available, send someone to find a signal or alert a ranger while someone stays with the injured climber. A whistle or headlamp can help signal your location.</dd>
              </div>
            </dl>
            <a href="https://www.nps.gov/articles/gtgemergencyplan.htm">National Park Service outdoor emergency plan</a>
          </section>

          <section className={styles.section}>
            <h2>Before you climb</h2>
            <p>Share your route and expected return time with someone off the trip. Carry an offline map, first-aid kit, headlamp, and a way to call for help in areas without mobile coverage.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
