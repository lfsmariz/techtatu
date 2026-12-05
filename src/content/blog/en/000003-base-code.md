---
title: 'Base Code'
description: 'A guide to understanding how RAG works'
pubDate: 'Nov 15 2025'
heroImage: '../../../assets/software-develop.webp'
draft: true
locale: en
translationKey: 000003-base-code
---

```javascript
import ollama from 'ollama'
import Database from "better-sqlite3";
import * as sqliteVec from "sqlite-vec";
import fs from 'fs'

const db = new Database("embbedingstest.db");

sqliteVec.load(db);

const { vec_version } = db
  .prepare("SELECT vec_version() AS vec_version;")
  .get();

console.log("vec_version:", vec_version);


db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS embeddings USING vec0(
        id TEXT PRIMARY KEY,
        content TEXT,
        embeddings FLOAT[768]
    );

`);

async function generateEmbbedings(text) {

    const single = await ollama.embed({
        model: 'embeddinggemma',
        input: text,
      })
      return new Float32Array(single.embeddings.flat())
}


async function generateEmbbedingsFromJournal() {
    db.prepare(`DELETE FROM embeddings`).run();

    for (let index = 0; index < 10; index++) {
        const journal = fs.readFileSync(`embbedings/journaling/journal${index}.md`, 'utf8')
        const embbedings = await generateEmbbedings(journal)
        const safeIndex = index.toString();

        db.prepare(`INSERT INTO embeddings(id, content, embeddings) VALUES (?, ?, ?)`).run(safeIndex, journal, embbedings)
    }
}

async function verifyJournal(similarJournals, search) {

    const journal = similarJournals.map(journal => journal.content).join('\n')

    const messages = [
        {
            role: 'system',
            content: ` You are a tool that answers questions based on the information provided
            `

        },
        {
            role: 'user',
            content: `based on the information provided:
            ${journal}

            , answer the question: ${search}`
        }
    ]

    const response = await ollama.chat({
        model: 'llama3.2:latest',
        messages: messages
    });
    return response.message.content;
}

async function consultSimilarJournals(query, k = 3) {
    const queryEmbeddings = await generateEmbbedings(query);

    const stmt = db.prepare(`
        SELECT id, content, distance
        FROM embeddings
        WHERE embeddings MATCH ?
          AND k = ?
        ORDER BY distance
    `);


    const rows = stmt.all(queryEmbeddings, k);
    return rows;
}

async function verifyAllJournaling(search) {

    let allJournals = ""

    for (let index = 0; index < 10; index++) {
        const journal = fs.readFileSync(`embbedings/journaling/journal${index}.md`, 'utf8')
        allJournals += journal + '\n';
    }

    const messages = [
        {
            role: 'system',
            content: ` You are a tool that answers questions based on the information provided
            `

        },
        {
            role: 'user',
            content: `based on the information provided:
            ${allJournals}

            , answer the question: ${search}`
        }
    ]

    const response = await ollama.chat({
        model: 'llama3.2:latest',
        messages: messages
    });
    return response.message.content;
}



const embbedings = await generateEmbbedingsFromJournal();
console.log("embbedings gerados");


const question = "what were the recent appointments and doctors?"
const similarJournals = await consultSimilarJournals(question, 3);
// console.log("Similar journals:", similarJournals);

const response = await verifyJournal(similarJournals, question);
console.log("Response using similar journals:", response);


const responseAllJournaling = await verifyAllJournaling(question);
console.log("Response using all journals:", responseAllJournaling);
```
