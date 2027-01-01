export const TIPOS: string[];
export const NOMES: Record<string, string>;
export function documento(tipo: string, versao: string): { tipo: string; titulo: string; texto: string };
export function gerar(versao: string): string;
export function publicada(): { arquivo: string; sql: string; versao: string };
export function pendencias(): string[];
