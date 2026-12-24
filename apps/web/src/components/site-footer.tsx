import styles from "./app-shell.module.css";

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <p>
        <strong>FinPath</strong> teaches you to read a company’s money in 15 short lessons. It explains numbers. It never tells you what to buy.
      </p>
      <p>Figures come from annual reports filed with the US regulator, the SEC, and are checked before they are shown.</p>
      <p>
        <a href="https://github.com/jay6688/finpath#readme" target="_blank" rel="noreferrer">How FinPath is built</a>
      </p>
    </footer>
  );
}
