import s from './Standards.module.css';

const STANDARDS = ['152-ФЗ', '187-ФЗ · КИИ', 'ГОСТ Р 57580', 'Приказ ФСТЭК №21', 'PCI DSS 4.0', 'ISO/IEC 27001', 'OWASP ASVS', 'MITRE ATT&CK', 'CIS Benchmarks'];

export function Standards() {
  const row = [...STANDARDS, ...STANDARDS];
  return (
    <section className={s.root} aria-labelledby="standards-title">
      <h2 id="standards-title" className={s.caption}>
        Проверяем по стандартам, которые спросит регулятор
      </h2>
      <div className={s.viewport}>
        <ul className={s.track}>
          {row.map((name, i) => (
            <li key={i} className={s.item} aria-hidden={i >= STANDARDS.length}>
              {name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
