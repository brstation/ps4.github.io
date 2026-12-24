#!/usr/bin/env python3
"""
offsets_1302.py -- every PS4 13.02 constant this test kit uses, and where
each one comes from.

PROVENANCE LEGEND
  [MEASURED]  from this repo's js/ps4_offsets.js PS4["13.02"], which says:
              "kernel_rvas=MEASURED-from-kernel_1302.elf (16/16 GO)",
              "state=663-JB+KPATCH-PROVEN-on-hw-pass=51",
              "kpatch=1302.bin-HW-PROVEN-KEXEC-rc0"
  [HW-PROVEN] executed successfully on a real 13.02 console by this repo's
              browser chain (the aio / bug663 route)
  [AFTERGLOW] from js/afterglow.js's sandbox escape, HW-PROVEN on 14.00/14.02.
              Struct layouts are extremely stable across adjacent firmware
              builds; 13.00/13.02/13.04/13.50/13.52 in this repo's table all
              share the same k_prison0/k_rootvnode values, which is direct
              evidence the 13.x kernel data layout does not move.
  [UNKNOWN]   nobody has measured this on 13.02 yet -- that is exactly what
              this kit is for.

Syscall numbers are PS4 Orbis (FreeBSD) numbers and are stable across ALL
PS4 firmware versions -- no porting needed for those.
"""

# ---------------------------------------------------------------------------
# kernel, kbase-relative                                    [MEASURED 13.02]
# ---------------------------------------------------------------------------
# IMPORTANT: both slots HOLD POINTERS. The jailbreak must READ the 8 bytes at
# kbase+K_PRISON0 to get the real prison0 address (afterglow: "holds a
# pointer to prison0, so read it"). Same for rootvnode.
K_PRISON0        = 0x1a5c0c0     # [MEASURED] dereference -> &prison0
K_ROOTVNODE      = 0x2136e90     # [MEASURED] dereference -> &rootvnode
K_SYSENT         = 0x1102b70     # [MEASURED] sysent table
K_SYSENT_661     = 0x110a760     # [MEASURED] the slot the aio chain hijacks
K_JMP_RSI        = 0x47b31       # [MEASURED] ff 26 = jmp qword [rsi]
K_KL_LOCK        = 0xe6c20       # [MEASURED]
K_EVF_CV         = 0x7849d8      # [MEASURED]
K_IDT_RSVD       = 0x1c1d50      # [MEASURED]
K_SYSCTL_HANDLE_INT = 0x3fa0a0   # [MEASURED]

# kpatch blob: ../bin/patches/1302.bin -- 314 bytes, position-independent
# ring-0 patch routine. [HW-PROVEN] this exact file was executed in kernel
# context on a real 13.02 console and returned rc0 ("KEXEC-rc0"). It derives
# its own kernel-text anchor from rdmsr(LSTAR), so it can be CALLED from
# ring 0 with no arguments and it applies the 13.02 kernel text patches.
KPATCH_PATH      = "../bin/patches/1302.bin"

# payload: ../bin/hen.bin -- ps4-hen pre-release-main-190, the single
# universal HEN for every firmware (4.74-14.05). Detects the firmware itself.
HEN_PATH         = "../bin/hen.bin"

# ---------------------------------------------------------------------------
# kernel struct offsets for the jailbreak writes                [AFTERGLOW]
# ---------------------------------------------------------------------------
# current thread: in ring 0, thread = *(gs:0)  (FreeBSD amd64 pc_curthread)
THREAD_PROC      = 0x08          # td->td_proc
PROC_UCRED       = 0x40          # p->p_ucred
PROC_FDT         = 0x48          # p->p_fd (filedesc)
UCRED_UID_OFFS   = (0x04, 0x08, 0x0c, 0x14)   # zeroed: uid/ruid/svuid/...
UCRED_NGROUPS    = 0x10          # u32 = 1
UCRED_PRISON     = 0x30          # cr_prison = *(&prison0)
UCRED_CAPS       = 0x60          # 16 bytes of 0xff (all capabilities)
FDT_RDIR         = 0x10          # fd_rdir = *(&rootvnode)
FDT_JDIR         = 0x18          # fd_jdir = *(&rootvnode)

# ---------------------------------------------------------------------------
# afterglow UAF tuning (js/afterglow.js TUNE)                    [AFTERGLOW]
# ---------------------------------------------------------------------------
# "sprays: 126 -- a hard floor, one short of it never lands"
UAF_SPRAYS       = 126           # UDP sockets (socket 2,2,0)
UAF_OBJECT       = 104           # setsockopt spray chunk size (128-byte zone)
UAF_APM_CLONES   = 20            # /dev/apm clone opens held
UAF_UNITS        = 32            # /dev/apm0..31 scan

# ---------------------------------------------------------------------------
# becore.elf -- the Media Player app                        [UNKNOWN 13.02]
# ---------------------------------------------------------------------------
# The media-player exploit hijacks a vtable inside becore.elf. The gadget
# offsets below are the 14.04 values from idntusemodz's research repo and
# are kept ONLY as reference -- they will almost certainly be WRONG on 13.02
# because becore.elf is a different binary in every firmware.
#
# The kit's "direct" dispatch variant needs NO gadget offsets at all: every
# 8-byte slot of the spray blob is SPRAY_BASE, so if the hijacked virtual
# method is a plain call-through, the jump lands straight on the shellcode.
# Try "direct" first. If it gets a TCP callback, the dispatch is clean and no
# becore.elf offsets are ever needed.
BECORE_CALL_RBX_OFF_1404  = 0xa9ed    # [14.04 REFERENCE ONLY]
BECORE_VTABLE33_OFF_1404  = 0x65910   # [14.04 REFERENCE ONLY]

# jemalloc heap guess for the media player process. The original research
# used 0x100000000 and bruteforced the becore.elf ASLR base. On 13.02 the
# heap layout is [UNKNOWN] -- the diag sweep covers a range of candidates.
SPRAY_BASE_DEFAULT = 0x100000000

# where the final shellcode maps HEN before calling it (same address the
# original research used; any RWX address works, this one is convention)
HEN_LOAD_ADDR     = 0x926200000

# ---------------------------------------------------------------------------
# PS4 Orbis syscall numbers -- stable across every firmware
# ---------------------------------------------------------------------------
SYS_READ, SYS_WRITE, SYS_OPEN, SYS_CLOSE = 3, 4, 5, 6
SYS_DUP, SYS_PIPE, SYS_IOCTL = 41, 42, 54
SYS_MPROTECT, SYS_SOCKET, SYS_CONNECT = 74, 97, 98
SYS_SETSOCKOPT, SYS_KEVENT, SYS_KQUEUE = 105, 363, 362
SYS_THR_EXIT = 431
SYS_CPUSET_SETAFFINITY = 488
SYS_MMAP = 477                 # mmap (FreeBSD/Orbis amd64) -- the same number
                               # used by every exploit in this repo and in the
                               # original research repo
SYS_DYNLIB_GET_LIST = 592
SYS_DYNLIB_GET_INFO = 593
SYS_GETUID = 24                # FreeBSD getuid -- used by the final check
