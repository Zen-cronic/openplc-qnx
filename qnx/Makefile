# Cross-build of the OpenPLC Runtime v4 core (plc_main) for QNX 8.0 x86_64.
# Usage: source ~/qnx800/qnxsdp-env.sh && make -C qnx
ARCH    ?= x86_64
CC      := qcc -Vgcc_nto$(ARCH)
CXX     := q++ -Vgcc_nto$(ARCH)_cxx
ROOT    := ../upstream/openplc-runtime
SRC     := $(ROOT)/core/src
OUT     := build-qnx
PYINC   := $(QNX_TARGET)/usr/include/python3.13
PYLIB   := -lpython3.13

RUN_DIR ?= /data/plc/run
CPPFLAGS := -I$(SRC)/plc_app -I$(SRC)/plc_app/utils -I$(PYINC) -D_QNX_SOURCE -DOPENPLC_RUN_DIR='"$(RUN_DIR)"'
CFLAGS   := -O2 -fPIC -Wall -Wextra -std=gnu11
CXXFLAGS := -O2 -fPIC -Wall -Wextra -std=gnu++17

C_SRCS := plc_app/plc_main.c plc_app/utils/log.c plc_app/utils/utils.c \
  plc_app/utils/watchdog.c plc_app/located_globals.c plc_app/journal_buffer.c \
  plc_app/plc_switch.c plc_app/plc_boot.c plc_app/plcapp_manager.c \
  plc_app/scan_cycle_manager.c plc_app/task_policy.c drivers/plugin_driver.c \
  drivers/plugin_config.c drivers/plugin_plc_requests.c drivers/vpp_plugin_seal.c \
  plc_app/unix_socket.c plc_app/debug_handler.c plc_app/client_tcp_udp.c
CXX_SRCS := plc_app/image_tables.cpp plc_app/debug_write_journal.cpp \
  plc_app/plc_retain.cpp plc_app/plc_retain_file_store.cpp plc_app/plc_state_manager.cpp

OBJS := $(addprefix $(OUT)/,$(C_SRCS:.c=.o) $(CXX_SRCS:.cpp=.o))

all: $(OUT)/plc_main

$(OUT)/%.o: $(SRC)/%.c
	@mkdir -p $(dir $@)
	$(CC) $(CPPFLAGS) $(CFLAGS) -c $< -o $@

$(OUT)/%.o: $(SRC)/%.cpp
	@mkdir -p $(dir $@)
	$(CXX) $(CPPFLAGS) $(CXXFLAGS) -c $< -o $@

# -Wl,-E exports the executable's symbols to dlopen'd program modules (CMake's -rdynamic).
$(OUT)/plc_main: $(OBJS)
	$(CXX) -Wl,-E -o $@ $^ $(PYLIB) -lsocket

clean:
	rm -rf $(OUT)
.PHONY: all clean

# PLC program module (what scripts/compile.sh + Makefile.strucpp build on Linux).
# PROGRAM=rung_follow|rung_inverted; output build-qnx/libplc_<name>.so
PROGRAM  ?= rung_follow
PROG_DIR := ../programs/$(PROGRAM)
STRT_INC := ../upstream/strucpp-runtime/include
SHIM     := $(ROOT)/core/strucpp_runtime/runtime_v4_entry.cpp
PLC_CXXFLAGS := -std=gnu++17 -O1 -fPIC -Wall -DSTRUCPP_THREADED -Wno-unknown-pragmas \
  -Wno-deprecated-declarations -I$(PROG_DIR) -I$(STRT_INC) -I$(SRC)/plc_app/include
PROG_OUT := $(OUT)/prog_$(PROGRAM)
PROG_OBJS := $(patsubst $(PROG_DIR)/%.cpp,$(PROG_OUT)/%.o,$(wildcard $(PROG_DIR)/*.cpp)) \
  $(PROG_OUT)/runtime_v4_entry.o $(PROG_OUT)/python_loader.o

program: $(OUT)/libplc_$(PROGRAM).so

$(PROG_OUT)/%.o: $(PROG_DIR)/%.cpp $(PROG_DIR)/generated.hpp
	@mkdir -p $(dir $@)
	$(CXX) $(PLC_CXXFLAGS) -include iec_python.h -c $< -o $@

$(PROG_OUT)/runtime_v4_entry.o: $(SHIM) $(PROG_DIR)/generated.hpp $(PROG_DIR)/defines.h
	@mkdir -p $(dir $@)
	$(CXX) $(PLC_CXXFLAGS) -DSTRUCPP_SHIM_HAS_RETAIN -c $< -o $@

$(PROG_OUT)/python_loader.o: $(SRC)/plc_app/python_loader.c
	@mkdir -p $(dir $@)
	$(CC) -O2 -fPIC -I$(SRC)/plc_app -c $< -o $@

$(OUT)/libplc_$(PROGRAM).so: $(PROG_OBJS)
	$(CXX) -shared -fPIC -o $@ $^

# QNX I/O native plugin
plugin: $(OUT)/libqnxio_plugin.so
$(OUT)/libqnxio_plugin.so: plugins/qnx_io_plugin.c
	@mkdir -p $(OUT)
	$(CC) -O2 -fPIC -shared -Wall -o $@ $<
.PHONY: program plugin

# Control-socket client (stands in for the web server's START/STOP calls)
tools: $(OUT)/plcctl $(OUT)/plcio_rm
$(OUT)/plcio_rm: tools/plcio_rm.c
	@mkdir -p $(OUT)
	$(CC) -O2 -Wall -o $@ $<
$(OUT)/plcctl: tools/plcctl.c
	@mkdir -p $(OUT)
	$(CC) -O2 -Wall -o $@ $< -lsocket
.PHONY: tools
