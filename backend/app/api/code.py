import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
from typing import Dict, List
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter()

MAX_CODE_CHARS = 50_000


class CodeExecutionRequest(BaseModel):
    language: str
    code: str = Field(..., max_length=MAX_CODE_CHARS)


def _sanitized_sandbox_env(temp_dir: str) -> Dict[str, str]:
    """
    Constructs a minimal subprocess environment stripped of all application secrets
    (DATABASE_URL, REDIS_URL, SECRET_KEY, ENCRYPTION_MASTER_KEY, provider API keys).
    """
    allow_keys = ("PATH", "PATHEXT", "SYSTEMROOT", "WINDIR", "COMSPEC", "OS", "LANG", "LC_ALL")
    safe_env = {k: os.environ[k] for k in allow_keys if k in os.environ}
    safe_env["TEMP"] = temp_dir
    safe_env["TMP"] = temp_dir
    safe_env["HOME"] = temp_dir
    safe_env["USERPROFILE"] = temp_dir
    safe_env["DOTNET_CLI_HOME"] = temp_dir
    return safe_env


def _run_isolated_subprocess(
    cmd: List[str],
    *,
    temp_dir: str,
    timeout: int = 20,
    not_found_hint: str = "",
) -> tuple[str, bool]:
    try:
        result = subprocess.run(
            cmd,
            cwd=temp_dir,
            env=_sanitized_sandbox_env(temp_dir),
            capture_output=True,
            text=True,
            timeout=timeout,
            shell=False,
        )
        out = result.stdout or ""
        if result.returncode != 0:
            err_tail = result.stderr or f"Process exited with code {result.returncode}"
            return (f"{out}\n{err_tail}" if out else err_tail), True
        if result.stderr:
            return (f"{out}\n" if out else "") + "[Runtime Diagnostics / Warnings]:\n" + result.stderr, False
        return out, False
    except FileNotFoundError:
        return not_found_hint or f"Execution failed: '{cmd[0]}' is not installed or not in PATH.", True
    except subprocess.TimeoutExpired:
        return f"Execution timed out (limit: {timeout}s).", True
    except Exception as exc:
        return f"Execution failed: {exc}", True


@router.post("/execute")
async def execute_code(request: CodeExecutionRequest):
    if os.getenv("ENABLE_HOST_CODE_SANDBOX", "true").strip().lower() not in ("1", "true", "yes"):
        raise HTTPException(status_code=403, detail="Host code execution sandbox is disabled by server policy.")

    output = ""
    error = False
    start_time = time.time()

    # Normalize language name
    lang = (request.language or "").lower().strip()
    if lang in ["py", "python3"]:
        lang = "python"
    elif lang in ["js", "javascript", "ts"]:
        lang = "typescript"
    elif lang in ["c++", "cpp"]:
        lang = "c"
    elif lang in ["cs", "c#"]:
        lang = "csharp"
    elif lang in ["sqlite", "postgres", "postgresql"]:
        lang = "sql"

    with tempfile.TemporaryDirectory() as temp_dir:
        if lang == "python":
            file_path = os.path.join(temp_dir, "script.py")
            with open(file_path, "w", encoding="utf-8") as f:
                f.write(request.code)
            python_bin = sys.executable or "python"
            output, error = _run_isolated_subprocess([python_bin, file_path], temp_dir=temp_dir, timeout=20)

        elif lang == "typescript":
            file_path = os.path.join(temp_dir, "script.ts")
            with open(file_path, "w", encoding="utf-8") as f:
                f.write(request.code)
            npx_bin = shutil.which("npx") or "npx"
            output, error = _run_isolated_subprocess(
                [npx_bin, "tsx", file_path],
                temp_dir=temp_dir,
                timeout=20,
                not_found_hint="Execution failed: 'npx' / 'tsx' runtime is not available on the host.",
            )

        elif lang == "sql":
            try:
                conn = sqlite3.connect(":memory:")
                cursor = conn.cursor()
                cursor.execute("""
                    CREATE TABLE IF NOT EXISTS users (
                        id INTEGER PRIMARY KEY,
                        name TEXT NOT NULL,
                        email TEXT NOT NULL,
                        role TEXT DEFAULT 'developer',
                        credits INTEGER DEFAULT 100
                    );
                """)
                cursor.executemany("""
                    INSERT INTO users (id, name, email, role, credits) VALUES (?, ?, ?, ?, ?)
                """, [
                    (1, "Alice Walker", "alice@example.com", "admin", 250),
                    (2, "Bob Smith", "bob@example.com", "developer", 180),
                    (3, "Charlie Davis", "charlie@example.com", "designer", 120),
                    (4, "Diana Prince", "diana@example.com", "lead", 500)
                ])
                conn.commit()

                statements = [s.strip() for s in request.code.split(';') if s.strip()]
                sql_outputs = []
                for stmt in statements:
                    cursor.execute(stmt)
                    if cursor.description:
                        columns = [desc[0] for desc in cursor.description]
                        rows = cursor.fetchall()
                        col_widths = [max(len(str(col)), max((len(str(row[i])) for row in rows), default=0)) for i, col in enumerate(columns)]
                        header = " | ".join(col.ljust(col_widths[i]) for i, col in enumerate(columns))
                        divider = "-+-".join("-" * col_widths[i] for i in range(len(columns)))
                        row_strs = [" | ".join(str(val).ljust(col_widths[i]) for i, val in enumerate(row)) for row in rows]
                        table_str = f"{header}\n{divider}\n" + ("\n".join(row_strs) if row_strs else "(0 rows returned)")
                        sql_outputs.append(f"-- Query: {stmt}\n{table_str}\n({len(rows)} rows)")
                    else:
                        conn.commit()
                        sql_outputs.append(f"-- Statement: {stmt}\nQuery OK ({cursor.rowcount} rows affected)")

                output = "\n\n".join(sql_outputs) if sql_outputs else "Query executed successfully."
            except Exception as e:
                output = f"[SQL Execution Error]: {e}"
                error = True

        elif lang == "java":
            file_path = os.path.join(temp_dir, "Main.java")
            with open(file_path, "w", encoding="utf-8") as f:
                f.write(request.code)
            output, error = _run_isolated_subprocess(
                ["java", file_path],
                temp_dir=temp_dir,
                timeout=20,
                not_found_hint="Execution failed: 'java' is not installed or not in PATH on the host server.",
            )

        elif lang == "c":
            file_path = os.path.join(temp_dir, "main.c")
            exe_path = os.path.join(temp_dir, "main.exe") if os.name == 'nt' else os.path.join(temp_dir, "main")
            with open(file_path, "w", encoding="utf-8") as f:
                f.write(request.code)
            comp_out, comp_err = _run_isolated_subprocess(
                ["gcc", file_path, "-o", exe_path],
                temp_dir=temp_dir,
                timeout=20,
                not_found_hint="Execution failed: 'gcc' is not installed or not in PATH on the host server.",
            )
            if comp_err:
                output = "Compilation Failed:\n" + comp_out if not comp_out.startswith("Execution failed") else comp_out
                error = True
            else:
                output, error = _run_isolated_subprocess([exe_path], temp_dir=temp_dir, timeout=15)

        elif lang == "csharp":
            file_path = os.path.join(temp_dir, "script.csx")
            with open(file_path, "w", encoding="utf-8") as f:
                f.write(request.code)
            output, error = _run_isolated_subprocess(
                ["dotnet", "script", file_path],
                temp_dir=temp_dir,
                timeout=20,
                not_found_hint="Execution failed: 'dotnet script' is not installed or not in PATH on the host server.",
            )

        else:
            output = f"Language '{request.language}' is not yet supported in this sandbox."
            error = True

    execution_time_ms = int((time.time() - start_time) * 1000)
    return {
        "output": output or "[Program completed with no output]",
        "error": error,
        "execution_time_ms": execution_time_ms
    }
