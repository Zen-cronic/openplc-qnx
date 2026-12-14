ifndef QCONFIG
QCONFIG=qconfig.mk
endif
include $(QCONFIG)
include $(MKFILES_ROOT)/qmacros.mk

# QNX build of the OpenPLC Runtime v4 core plus this repo's QNX pieces.
# Same approach as the qnx-ports build files for openplc-runtime: upstream is
# cloned at a pinned commit and patched (scripts/fetch-upstream.sh), then its
# plc_main sources are compiled with qcc/q++ for each CPU variant.
#
#   source $QNX_SDP/qnxsdp-env.sh    (the SDP 8.0 install, e.g. ~/qnx800)
#   scripts/fetch-upstream.sh
#   make -C qnx                     # every CPU variant
#   make -C qnx/nto-x86_64-o stage  # one CPU, copied to build/stage/x86_64/
#
# Nothing is installed into the SDP: `install` is disabled and `stage` copies
# into this repo's build/ folder.

NAME = openplc-qnx

REPO_ROOT := $(abspath $(PROJECT_ROOT)/..)
QNX_PROJECT_ROOT ?= $(REPO_ROOT)/build/src/openplc-runtime
STRUCPP_ROOT ?= $(REPO_ROOT)/build/src/strucpp
STAGE_DIR ?= $(REPO_ROOT)/build/stage/$(CPUVARDIR)

# Keep the SDP's install machinery away from $QNX_TARGET.
override INSTALL_ROOT_nto := $(STAGE_DIR)
override INSTALL_DIRECTORY := /dev/null

# Directory on the target for the runtime's control socket, log socket and
# watchdog marker (patches/openplc-runtime/0003). The QNX root is read-only.
OPENPLC_RUN_DIR ?= /data/plc/run

ALL_DEPENDENCIES = $(NAME)_all
.PHONY: $(NAME)_all stage install check clean programs

include $(MKFILES_ROOT)/qtargets.mk

CC_Q  = qcc -Vgcc_nto$(CPUVARDIR)
CXX_Q = q++ -Vgcc_nto$(CPUVARDIR)_cxx

# plc_main: upstream's add_executable(plc_main ...) list (core/src/CMakeLists.txt).
# Upstream's CMake needs pkg-config's python3-embed and links libdl and
# libpthread, none of which exist for QNX, so the sources are compiled here.
OPENPLC_SRC = $(QNX_PROJECT_ROOT)/core/src
OPENPLC_C_SRCS = plc_app/plc_main.c plc_app/utils/log.c plc_app/utils/utils.c \
	plc_app/utils/watchdog.c plc_app/located_globals.c plc_app/journal_buffer.c \
	plc_app/plc_switch.c plc_app/plc_boot.c plc_app/plcapp_manager.c \
	plc_app/scan_cycle_manager.c plc_app/task_policy.c drivers/plugin_driver.c \
	drivers/plugin_config.c drivers/plugin_plc_requests.c drivers/vpp_plugin_seal.c \
	plc_app/unix_socket.c plc_app/debug_handler.c plc_app/client_tcp_udp.c
OPENPLC_CXX_SRCS = plc_app/image_tables.cpp plc_app/debug_write_journal.cpp \
	plc_app/plc_retain.cpp plc_app/plc_retain_file_store.cpp plc_app/plc_state_manager.cpp
OPENPLC_OBJS = $(addprefix build/core/,$(OPENPLC_C_SRCS:.c=.o) $(OPENPLC_CXX_SRCS:.cpp=.o))

# The runtime embeds Python for its Python plugins; the SDP ships Python 3.13.
OPENPLC_CPPFLAGS = -I$(OPENPLC_SRC)/plc_app -I$(OPENPLC_SRC)/plc_app/utils \
	-I$(QNX_TARGET)/usr/include/python3.13 -D_QNX_SOURCE \
	-DOPENPLC_RUN_DIR='"$(OPENPLC_RUN_DIR)"'
# Upstream's warnings and hardening, without -Werror.
OPENPLC_FLAGS = -O2 -fPIC -Wall -Wextra -Wformat -Werror=format-security \
	-fstack-protector-strong -D_FORTIFY_SOURCE=2
# -Wl,-E exports the runtime's symbols to the program module it dlopen()s
# (upstream links with -rdynamic).
OPENPLC_LDFLAGS = -Wl,-E -Wl,--build-id=md5
OPENPLC_LIBS = -lpython3.13 -lsocket

# This repo's QNX code.
QNX_DIR   = $(PROJECT_ROOT)
LINE_INC  = -I$(REPO_ROOT)/include
QFLAGS    = -O2 -Wall -Wextra -std=gnu11 -D_QNX_SOURCE
PLUGIN_INC = -I$(OPENPLC_SRC)/drivers -I$(OPENPLC_SRC)/plc_app -I$(OPENPLC_SRC)/lib
PLUGINS   = $(patsubst $(QNX_DIR)/plugins/%_plugin.c,build/plugins/lib%_plugin.so,$(wildcard $(QNX_DIR)/plugins/*_plugin.c))
# The Raspberry Pi 5 backend for lineplant (plant = pi, plant/pi_io.c) and the
# gpiotool first-boot checker. Built for aarch64le by default; PLANT_PI=1 or 0
# overrides. They compile against QNX's rpi_gpio message header, which
# scripts/fetch-upstream.sh fetches into build/src (it is not committed).
ifeq ($(CPU),aarch64)
PLANT_PI ?= 1
else
PLANT_PI ?= 0
endif
RPI_GPIO_INC ?= $(REPO_ROOT)/build/src/rpi-hw-samples/common/system/gpio
PI_ON     = $(filter 1,$(PLANT_PI))
PI_FLAGS  = $(if $(PI_ON),-DPLANT_PI -I$(RPI_GPIO_INC))
PI_SRCS   = $(if $(PI_ON),$(REPO_ROOT)/plant/pi_io.c)

# plcio_rm (the first version's /dev/plc/in0, out0) is not built by default, so
# /dev/plc has one owner: lineplant. WITH_PLCIO_RM=1 builds it.
TOOLS     = build/bin/plcctl build/bin/cpuload build/bin/privcheck $(if $(WITH_PLCIO_RM),build/bin/plcio_rm) $(if $(PI_ON),build/bin/gpiotool)
LINE_BINS = $(if $(wildcard $(REPO_ROOT)/plant/lineplant.c),build/bin/lineplant) \
	$(if $(wildcard $(REPO_ROOT)/supervisor/linesup.c),build/bin/linesup build/bin/linekill) \
	$(if $(wildcard $(REPO_ROOT)/hmi-server/hmi_server.c),build/bin/hmi-server)

# Program modules: one libplc_<name>.so per folder in programs/ (what
# scripts/compile.sh and Makefile.strucpp build on Linux, but with q++ on the
# host, because a QNX target has no compiler).
PROGRAMS ?= $(notdir $(patsubst %/generated.hpp,%,$(wildcard $(REPO_ROOT)/programs/*/generated.hpp)))
PROGRAM_SOS = $(foreach p,$(PROGRAMS),build/programs/libplc_$(p).so)
STRT_INC = $(STRUCPP_ROOT)/src/runtime/include
SHIM = $(QNX_PROJECT_ROOT)/core/strucpp_runtime/runtime_v4_entry.cpp
PLC_CXXFLAGS = -std=gnu++17 -O1 -fPIC -Wall -DSTRUCPP_THREADED -Wno-unknown-pragmas \
	-Wno-deprecated-declarations -I$(STRT_INC) -I$(OPENPLC_SRC)/plc_app/include

ifndef NO_TARGET_OVERRIDE
$(NAME)_all: build/bin/plc_main $(PLUGINS) $(TOOLS) $(LINE_BINS) programs

build/core/%.o: $(OPENPLC_SRC)/%.c | upstream_ready
	@mkdir -p $(dir $@)
	$(CC_Q) $(OPENPLC_CPPFLAGS) $(OPENPLC_FLAGS) -std=gnu11 -c $< -o $@

build/core/%.o: $(OPENPLC_SRC)/%.cpp | upstream_ready
	@mkdir -p $(dir $@)
	$(CXX_Q) $(OPENPLC_CPPFLAGS) $(OPENPLC_FLAGS) -std=gnu++17 -c $< -o $@

build/bin/plc_main: $(OPENPLC_OBJS)
	@mkdir -p $(dir $@)
	$(CXX_Q) $(OPENPLC_LDFLAGS) -o $@ $^ $(OPENPLC_LIBS)

build/plugins/lib%_plugin.so: $(QNX_DIR)/plugins/%_plugin.c $(wildcard $(REPO_ROOT)/include/*.h) | upstream_ready
	@mkdir -p $(dir $@)
	$(CC_Q) $(QFLAGS) -fPIC -shared $(PLUGIN_INC) $(LINE_INC) -o $@ $<

build/bin/plcctl: $(QNX_DIR)/tools/plcctl.c
	@mkdir -p $(dir $@)
	$(CC_Q) $(QFLAGS) -o $@ $< -lsocket

build/bin/cpuload: $(QNX_DIR)/tools/cpuload.c
	@mkdir -p $(dir $@)
	$(CC_Q) $(QFLAGS) -o $@ $<

build/bin/privcheck: $(QNX_DIR)/tools/privcheck.c $(REPO_ROOT)/include/runas.h
	@mkdir -p $(dir $@)
	$(CC_Q) $(QFLAGS) $(LINE_INC) -o $@ $<

build/bin/plcio_rm: $(QNX_DIR)/tools/plcio_rm.c
	@mkdir -p $(dir $@)
	$(CC_Q) $(QFLAGS) -o $@ $<

build/bin/lineplant: $(REPO_ROOT)/plant/lineplant.c $(PI_SRCS) $(REPO_ROOT)/plant/pi_io.h $(REPO_ROOT)/include/line.h $(REPO_ROOT)/include/secpol_attach.h | $(if $(PI_ON),rpi_gpio_ready)
	@mkdir -p $(dir $@)
	$(CC_Q) $(QFLAGS) $(LINE_INC) $(PI_FLAGS) -o $@ $(REPO_ROOT)/plant/lineplant.c $(PI_SRCS) -lm

build/bin/gpiotool: $(QNX_DIR)/tools/gpiotool.c | rpi_gpio_ready
	@mkdir -p $(dir $@)
	$(CC_Q) $(QFLAGS) $(PI_FLAGS) -o $@ $< -lm

build/bin/linesup: $(REPO_ROOT)/supervisor/linesup.c $(REPO_ROOT)/include/line.h $(REPO_ROOT)/include/runas.h
	@mkdir -p $(dir $@)
	$(CC_Q) $(QFLAGS) $(LINE_INC) -o $@ $< -lsocket

# linekill -m writes the analyzer marker pin through rpi_gpio: Pi build only.
build/bin/linekill: $(REPO_ROOT)/supervisor/linekill.c $(REPO_ROOT)/include/line.h | $(if $(PI_ON),rpi_gpio_ready)
	@mkdir -p $(dir $@)
	$(CC_Q) $(QFLAGS) $(LINE_INC) $(PI_FLAGS) -o $@ $< -lsocket

# Bench rehearsal without a Pi (opt-in, x86_64): lineplant and linekill built
# with the Pi backend, and fake_rpi_gpio, a stand-in for QNX's rpi_gpio that
# answers the same messages at /dev/gpio/msg on the QEMU target and logs every
# pin write. Not QNX's rpi_gpio and not hardware: it checks our side of the
# messages and the bench logic. qnx/demo-pi.sh DRY=1 PLANT=bench builds and uses it.
#   make -C qnx/nto-x86_64-o benchtest      -> build/benchtest/
BENCH_FLAGS = -DPLANT_PI -I$(RPI_GPIO_INC)
.PHONY: benchtest
benchtest: build/benchtest/lineplant build/benchtest/linekill build/benchtest/fake_rpi_gpio

build/benchtest/lineplant: $(REPO_ROOT)/plant/lineplant.c $(REPO_ROOT)/plant/pi_io.c $(REPO_ROOT)/plant/pi_io.h $(REPO_ROOT)/include/line.h $(REPO_ROOT)/include/secpol_attach.h | rpi_gpio_ready
	@mkdir -p $(dir $@)
	$(CC_Q) $(QFLAGS) $(LINE_INC) $(BENCH_FLAGS) -o $@ $(REPO_ROOT)/plant/lineplant.c $(REPO_ROOT)/plant/pi_io.c -lm

build/benchtest/linekill: $(REPO_ROOT)/supervisor/linekill.c $(REPO_ROOT)/include/line.h | rpi_gpio_ready
	@mkdir -p $(dir $@)
	$(CC_Q) $(QFLAGS) $(LINE_INC) $(BENCH_FLAGS) -o $@ $< -lsocket

build/benchtest/fake_rpi_gpio: $(QNX_DIR)/tools/fake_rpi_gpio.c | rpi_gpio_ready
	@mkdir -p $(dir $@)
	$(CC_Q) $(QFLAGS) $(BENCH_FLAGS) -o $@ $<

build/bin/hmi-server: $(REPO_ROOT)/hmi-server/hmi_server.c $(REPO_ROOT)/include/line.h
	@mkdir -p $(dir $@)
	$(CC_Q) $(QFLAGS) $(LINE_INC) -o $@ $< -lsocket

programs: $(PROGRAM_SOS)

# One program module: the Editor's generated *.cpp, the runtime's STruC++
# shim and the python loader stub, as scripts/Makefile.strucpp links them.
define PROGRAM_RULES
build/programs/$(1)/%.o: $(REPO_ROOT)/programs/$(1)/%.cpp $(REPO_ROOT)/programs/$(1)/generated.hpp | upstream_ready
	@mkdir -p $$(dir $$@)
	$$(CXX_Q) $$(PLC_CXXFLAGS) -I$(REPO_ROOT)/programs/$(1) -include iec_python.h -c $$< -o $$@
build/programs/$(1)/runtime_v4_entry.o: $$(SHIM) $(REPO_ROOT)/programs/$(1)/generated.hpp | upstream_ready
	@mkdir -p $$(dir $$@)
	$$(CXX_Q) $$(PLC_CXXFLAGS) -I$(REPO_ROOT)/programs/$(1) -DSTRUCPP_SHIM_HAS_RETAIN -c $$< -o $$@
build/programs/$(1)/python_loader.o: $$(OPENPLC_SRC)/plc_app/python_loader.c | upstream_ready
	@mkdir -p $$(dir $$@)
	$$(CC_Q) -O2 -fPIC -I$$(OPENPLC_SRC)/plc_app -c $$< -o $$@
build/programs/libplc_$(1).so: $(patsubst $(REPO_ROOT)/programs/$(1)/%.cpp,build/programs/$(1)/%.o,$(wildcard $(REPO_ROOT)/programs/$(1)/*.cpp)) build/programs/$(1)/runtime_v4_entry.o build/programs/$(1)/python_loader.o
	$$(CXX_Q) -shared -fPIC -o $$@ $$^
endef
$(foreach p,$(PROGRAMS),$(eval $(call PROGRAM_RULES,$(p))))

rpi_gpio_ready:
	@test -f $(RPI_GPIO_INC)/sys/rpi_gpio.h || \
		{ echo "QNX's rpi_gpio.h not found at $(RPI_GPIO_INC): run scripts/fetch-upstream.sh (or build with PLANT_PI=0)"; exit 1; }

# Stop early with a clear message if the source tree is missing or unpatched.
upstream_ready:
	@test -f $(OPENPLC_SRC)/plc_app/plc_main.c || \
		{ echo "openplc-runtime not found at $(QNX_PROJECT_ROOT): run scripts/fetch-upstream.sh"; exit 1; }
	@grep -q OPENPLC_RUN_DIR $(OPENPLC_SRC)/plc_app/unix_socket.h || \
		{ echo "patches/openplc-runtime not applied: run scripts/fetch-upstream.sh"; exit 1; }
	@test -f $(STRT_INC)/iec_types.hpp || \
		{ echo "STruC++ runtime headers not found at $(STRT_INC): run scripts/fetch-upstream.sh"; exit 1; }

# Everything the target needs, in the layout qnx/deploy.sh copies to /data/plc.
stage: $(NAME)_all
	@case "$(STAGE_DIR)" in "$(QNX_TARGET)"*) echo "refusing to stage into the SDP"; exit 1;; esac
	mkdir -p $(STAGE_DIR)/bin $(STAGE_DIR)/lib $(STAGE_DIR)/plugins $(STAGE_DIR)/programs
	cp -f build/bin/* $(STAGE_DIR)/bin/
	cp -f build/plugins/*.so $(STAGE_DIR)/plugins/
	cp -f build/programs/*.so $(STAGE_DIR)/programs/
	cp -f $(QNX_TARGET)/$(CPUVARDIR)/usr/lib/libc++.so.2 $(QNX_TARGET)/$(CPUVARDIR)/usr/lib/libpython3.13.so.1.0 $(STAGE_DIR)/lib/

install:
	@echo "install is disabled: it would write into the SDP. Use 'make stage' (-> $(STAGE_DIR))."; exit 1

clean iclean spotless:
	rm -rf build

uninstall:
endif

.PHONY: upstream_ready rpi_gpio_ready
