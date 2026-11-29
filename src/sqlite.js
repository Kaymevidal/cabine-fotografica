'use strict';

/**
 * SQLite sem módulo nativo.
 *
 * O projeto usava better-sqlite3, que é compilado para cada sistema: na
 * máquina do totem isso vira "npm install" com compilador, e impede
 * empacotar tudo num executável que a pessoa só abre com dois cliques.
 *
 * O Node traz SQLite de fábrica desde a versão 22 (`node:sqlite`). A API
 * é quase a mesma, então este arquivo veste a diferença e o storage.js
 * segue escrito como estava.
 */

const { DatabaseSync } = require('node:sqlite');

class Consulta {
  constructor(bd, texto) {
    this.bd = bd;
    this.texto = texto;
    this.preparada = null;
  }

  /* prepara só no primeiro uso: assim uma consulta escrita para uma tabela
     que ainda não existe não derruba a abertura do banco */
  get alvo() {
    if (!this.preparada) this.preparada = this.bd.prepare(this.texto);
    return this.preparada;
  }

  all(...valores) { return this.alvo.all(...valores); }
  get(...valores) { return this.alvo.get(...valores); }

  run(...valores) {
    const r = this.alvo.run(...valores);
    // better-sqlite3 chama de "changes"; node:sqlite, de "changes" também,
    // mas devolve BigInt — e o resto do código compara com número
    return {
      changes: Number(r.changes),
      lastInsertRowid: Number(r.lastInsertRowid),
    };
  }
}

class Database {
  constructor(caminho) {
    this.bd = new DatabaseSync(caminho);
  }

  pragma(texto) {
    // better-sqlite3: bd.pragma('journal_mode = WAL')
    return this.bd.exec(`PRAGMA ${texto}`);
  }

  exec(texto) { return this.bd.exec(texto); }

  prepare(texto) { return new Consulta(this.bd, texto); }

  /**
   * better-sqlite3 devolve uma função que roda tudo numa transação.
   * Aqui é a mesma ideia, escrita à mão: se algo estourar no meio, desfaz.
   */
  transaction(funcao) {
    return (...argumentos) => {
      this.bd.exec('BEGIN');
      try {
        const resultado = funcao(...argumentos);
        this.bd.exec('COMMIT');
        return resultado;
      } catch (erro) {
        try { this.bd.exec('ROLLBACK'); } catch (_) { /* já desfeito */ }
        throw erro;
      }
    };
  }

  close() { return this.bd.close(); }
}

module.exports = Database;
