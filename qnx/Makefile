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
