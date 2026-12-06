import fs from 'fs'
import path from 'path'

const NUMERIC_KEYS = ['[BNZPROJECTID]', '[BNZTRACKERID]', '[BNZASSIGNEDTOID]', '[BNZFIXEDVERSIONID]']

const DEV_TRACKER_DIR = ['public', 'IssueTemplate', 'DevTracker']

/** Read a file from public/IssueTemplate/DevTracker; a missing file gets a message that names the file. */
export const readDevTrackerFile = async (fileName: string): Promise<string> => {
    const filePath = path.join(process.cwd(), ...DEV_TRACKER_DIR, fileName)
    try {
        return await fs.promises.readFile(filePath, 'utf-8')
    } catch (error: any) {
        if (error?.code === 'ENOENT') throw new Error(`Template file not found: IssueTemplate/DevTracker/${fileName}`)
        throw error
    }
}

const SAFE_FILE_NAME = /^[\w][\w.-]*$/

/**
 * Choose the template (.textile) and request (.json) files for a tracker type.
 * Names come from SupportTracker.json only and must be a plain file name, so they cannot escape the folder.
 * A missing override means the handler default; a configured-but-missing file is an error (no silent fallback).
 */
export const pickTemplateFiles = (
    entry: { template?: unknown; payload?: unknown } | undefined,
    defaults: { template: string; payload: string },
): { template: string; payload: string } => {
    const pick = (value: unknown, fallback: string, ext: string, label: string) => {
        if (value === undefined || value === null || value === '') return fallback
        if (typeof value !== 'string' || !SAFE_FILE_NAME.test(value) || value.includes('..') || !value.toLowerCase().endsWith(ext)) {
            throw new Error(`Invalid ${label} file name in SupportTracker.json: ${String(value)}`)
        }
        return value
    }
    return {
        template: pick(entry?.template, defaults.template, '.textile', 'template'),
        payload: pick(entry?.payload, defaults.payload, '.json', 'payload'),
    }
}

/** True when text contains a [BNZ...] placeholder token (replaceAllJson would substitute it in a later pass). */
export const containsPlaceholderToken = (text: string): boolean => /\[BNZ[A-Z0-9_]*\]/.test(text)

export const replaceAllJson = (text: string, replacements: Record<string, string>): string => {
    let output = text
    Object.entries(replacements).forEach(([key, value]) => {
        const rawValue = value ?? ''

        if (rawValue === '') {
            output = output.split(key).join(NUMERIC_KEYS.includes(key) ? 'null' : '""')
            return
        }

        const escapedValue = /^-?\d+$/.test(rawValue) ? rawValue : JSON.stringify(rawValue).slice(1, -1)
        output = output.split(key).join(escapedValue)
    })
    return output
}

export const renderDevTrackerPayload = async (
    templateFileName: string,
    replacements: Record<string, string>
) => {
    const jsonTemplate = await readDevTrackerFile(templateFileName)
    return JSON.parse(replaceAllJson(jsonTemplate, replacements))
}
