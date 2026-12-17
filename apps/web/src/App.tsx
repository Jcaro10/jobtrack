import { Board } from './board/Board';

function App() {
  return (
    <div className="page">
      <header className="top">
        <h1>JobTrack</h1>
        <p>Track your job applications from first contact to offer.</p>
      </header>
      <Board />
    </div>
  );
}

export default App;
