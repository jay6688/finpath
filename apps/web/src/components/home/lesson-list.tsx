import { SmallDesk } from "@/components/paper/small-desk";
import { lessonCatalog, lessonParts, lessonsInPart } from "@/lib/lesson-catalog";

import styles from "./home.module.css";
import { LessonCard } from "./progress";

/** Every lesson by part, each with its own desk seen from far away. */
export function LessonList({ large = false }: { large?: boolean }) {
  const groups = [
    ...lessonParts.map((part) => ({ key: `part-${part.number}`, kicker: `Part ${part.number}`, title: part.question, lessons: lessonsInPart(part.number) })),
    { key: "finish", kicker: "Finish", title: "Put the five answers on one sheet", lessons: lessonCatalog.filter((lesson) => lesson.part === null) },
  ];
  return (
    <div className={styles.parts} data-large={large || undefined}>
      {groups.map((group) => (
        <section key={group.key} className={styles.part} aria-label={`${group.kicker}: ${group.title}`}>
          <div>
            <p>{group.kicker}</p>
            <h3>{group.title}</h3>
          </div>
          <ol>
            {group.lessons.map((lesson) => (
              <li key={lesson.id}>
                <LessonCard id={lesson.id} goal={large}><SmallDesk id={lesson.id} /></LessonCard>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
