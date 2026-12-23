export default function PickProgress({current, solo = false}: {current: number; solo?: boolean}) {
  return <div className="fx-pick-progress">
    <ol aria-label="Film night steps">
      {['Mood', 'Evening', 'Pick', ...(solo ? [] : ['Plan'])].map((label, index) =>
        <li key={label} aria-current={current === index ? 'step' : undefined} data-complete={index < current}>
          {label}
        </li>)}
    </ol>
    <img src="/web/pip-hoodie.png" alt="" width="42" height="56"/>
  </div>;
}
