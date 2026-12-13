import errno
import os

if os.name == 'nt':
    import msvcrt
else:
    import fcntl


def acquire_file_lock(file):
    if os.name == 'nt':
        file.seek(0, os.SEEK_END)
        if file.tell() == 0:
            file.write('\0')
            file.flush()
        file.seek(0)
        try:
            msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError as exc:
            if exc.errno in (errno.EACCES, errno.EDEADLK) or getattr(exc, 'winerror', None) == 33:
                raise BlockingIOError(exc.errno, exc.strerror) from exc
            raise
    else:
        fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
